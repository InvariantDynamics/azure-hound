import { createAzureCredential, normalizeArmId } from "@threat-hound/core";
import type { DiscoveredResource } from "../types.js";

const DIAGNOSTIC_SETTINGS_API_VERSION = "2021-05-01-preview";
const MANAGEMENT_SCOPE = "https://management.azure.com/.default";
const DEFAULT_CONCURRENCY = Math.max(Number(process.env.THREAT_HOUND_AZURE_DIAGNOSTIC_SETTINGS_CONCURRENCY ?? 8), 1);
const REQUEST_TIMEOUT_MS = Math.max(Number(process.env.THREAT_HOUND_AZURE_DIAGNOSTIC_SETTINGS_TIMEOUT_MS ?? 15000), 1000);
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

type DiagnosticSettingsResponse = {
  value?: Array<{
    id?: string;
    name?: string;
    type?: string;
    properties?: Record<string, unknown>;
  }>;
};

export async function collectDiagnosticSettings(resources: DiscoveredResource[]): Promise<DiscoveredResource[]> {
  const candidates = resources.filter(shouldInspectDiagnosticSettings);
  if (candidates.length === 0) {
    return [];
  }

  const credential = createAzureCredential();
  const token = await credential.getToken(MANAGEMENT_SCOPE);
  if (!token?.token) {
    throw new Error("unable to acquire Azure management token for diagnostic settings collection");
  }

  const output: DiscoveredResource[] = [];
  for (let offset = 0; offset < candidates.length; offset += DEFAULT_CONCURRENCY) {
    const batch = candidates.slice(offset, offset + DEFAULT_CONCURRENCY);
    const batchResults = await Promise.all(batch.map((resource) => listDiagnosticSettingsForResource(resource, token.token)));
    for (const items of batchResults) {
      output.push(...items);
    }
  }

  return output;
}

function shouldInspectDiagnosticSettings(resource: DiscoveredResource): boolean {
  const type = resource.type.toLowerCase();
  if (type === "microsoft.insights/diagnosticsettings") {
    return false;
  }

  const segments = type.split("/");
  return segments.length <= 2;
}

async function listDiagnosticSettingsForResource(
  resource: DiscoveredResource,
  accessToken: string,
): Promise<DiscoveredResource[]> {
  const url = `https://management.azure.com${resource.id}/providers/Microsoft.Insights/diagnosticSettings?api-version=${DIAGNOSTIC_SETTINGS_API_VERSION}`;
  const response = await fetchWithRetry(url, accessToken, resource.id);

  if (!response) {
    return [];
  }

  const output: DiscoveredResource[] = [];
  for (const item of response.value ?? []) {
    const id = typeof item.id === "string" ? normalizeArmId(item.id) : undefined;
    if (!id) {
      continue;
    }

    output.push({
      id,
      name: String(item.name ?? id.split("/").at(-1) ?? "diagnostic-setting"),
      type: "microsoft.insights/diagnosticsettings",
      location: resource.location,
      subscriptionId: resource.subscriptionId,
      resourceGroup: resource.resourceGroup,
      tags: resource.tags,
      properties: {
        ...(item.properties ?? {}),
        parentResourceId: resource.id,
        parentResourceType: resource.type,
      },
    });
  }

  return output;
}

async function fetchWithRetry(url: string, accessToken: string, resourceId: string): Promise<DiagnosticSettingsResponse | null> {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response: Response;

    try {
      response = await fetch(url, {
        method: "GET",
        headers: {
          authorization: `Bearer ${accessToken}`,
          accept: "application/json",
        },
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      if (attempt >= 4) {
        console.warn(`diagnostic settings request failed for ${resourceId}: ${truncate(String(error))}`);
        return null;
      }

      await sleep(250 * attempt);
      continue;
    }
    clearTimeout(timeout);

    if (response.ok) {
      return (await response.json()) as DiagnosticSettingsResponse;
    }

    if (response.status === 400 || response.status === 403 || response.status === 404) {
      if (response.status === 403) {
        const message = await safeResponseText(response);
        console.warn(`unable to list diagnostic settings for ${resourceId} due to authorization failure: ${truncate(message)}`);
      }
      return null;
    }

    if (!RETRYABLE_STATUS_CODES.has(response.status)) {
      const message = await safeResponseText(response);
      console.warn(`unable to list diagnostic settings for ${resourceId}: ${response.status} ${truncate(message)}`);
      return null;
    }

    await sleep(250 * attempt);
  }

  return null;
}

async function safeResponseText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function truncate(value: string, length = 240): string {
  return value.length > length ? `${value.slice(0, length)}...` : value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
