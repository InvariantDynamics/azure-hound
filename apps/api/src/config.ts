import type { AppRole } from "@threat-hound/contracts";
import type { AuthConfig } from "./auth.js";

export type ApiConfig = {
  port: number;
  host: string;
  redisUrl: string;
  serviceBusConnectionString?: string;
  discoveryQueue: string;
  costQueue: string;
  tenantId?: string;
  auth: AuthConfig;
  assessmentLlm?: {
    provider: "openai-compatible";
    apiKey: string;
    baseUrl: string;
    model: string;
  };
};

export function loadConfig(): ApiConfig {
  return {
    port: Number(process.env.PORT ?? 4000),
    host: process.env.HOST ?? "0.0.0.0",
    redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
    serviceBusConnectionString: process.env.SERVICE_BUS_CONNECTION_STRING,
    discoveryQueue: process.env.SERVICE_BUS_DISCOVERY_QUEUE ?? "inventory-discovery",
    costQueue: process.env.SERVICE_BUS_COST_QUEUE ?? "inventory-cost",
    tenantId: process.env.AZURE_TENANT_ID,
    auth: loadAuthConfig(),
    assessmentLlm: loadAssessmentLlmConfig(),
  };
}

function loadAuthConfig(): AuthConfig {
  const mode = (process.env.AUTH_MODE ?? "entra").toLowerCase();
  const allowHeaderBypass = parseBoolean(process.env.AUTH_ALLOW_HEADER_BYPASS, false);
  const openPaths = parseCsv(process.env.AUTH_OPEN_PATHS) ?? ["/v1/health", "/v1/ready"];

  if (mode === "header") {
    return {
      mode: "header",
      allowHeaderBypass: true,
      openPaths,
    };
  }

  const tenantId = process.env.ENTRA_TENANT_ID ?? process.env.AZURE_TENANT_ID;
  if (!tenantId) {
    throw new Error("ENTRA_TENANT_ID or AZURE_TENANT_ID is required when AUTH_MODE=entra");
  }

  const audiences = parseCsv(process.env.ENTRA_API_AUDIENCES ?? process.env.ENTRA_CLIENT_ID) ?? [];
  if (audiences.length === 0) {
    throw new Error("ENTRA_API_AUDIENCES is required when AUTH_MODE=entra");
  }

  const defaultV2Issuer = `https://login.microsoftonline.com/${tenantId}/v2.0`;
  const defaultV1Issuer = `https://sts.windows.net/${tenantId}/`;

  const issuers = parseCsv(process.env.ENTRA_ISSUERS) ?? [defaultV2Issuer, defaultV1Issuer];
  const jwksUri = process.env.ENTRA_JWKS_URI ?? `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`;

  return {
    mode: "entra",
    allowHeaderBypass,
    openPaths,
    entra: {
      tenantId,
      audiences,
      issuers,
      jwksUri,
      groupRoleMap: buildGroupRoleMap(),
    },
  };
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value == null || value === "") {
    return fallback;
  }

  return value.toLowerCase() === "true" || value === "1";
}

function parseCsv(value: string | undefined): string[] | undefined {
  if (!value || value.trim() === "") {
    return undefined;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildGroupRoleMap(): Partial<Record<AppRole, string>> {
  const groupRoleMap: Partial<Record<AppRole, string>> = {};

  if (process.env.ENTRA_VIEWER_GROUP_ID) {
    groupRoleMap.viewer = process.env.ENTRA_VIEWER_GROUP_ID;
  }

  if (process.env.ENTRA_ANALYST_GROUP_ID) {
    groupRoleMap.analyst = process.env.ENTRA_ANALYST_GROUP_ID;
  }

  if (process.env.ENTRA_ADMIN_GROUP_ID) {
    groupRoleMap.admin = process.env.ENTRA_ADMIN_GROUP_ID;
  }

  return groupRoleMap;
}

function loadAssessmentLlmConfig():
  | {
      provider: "openai-compatible";
      apiKey: string;
      baseUrl: string;
      model: string;
    }
  | undefined {
  const provider = process.env.ASSESSMENT_LLM_PROVIDER?.trim().toLowerCase();
  if (!provider) {
    return undefined;
  }

  if (provider !== "openai-compatible" && provider !== "openai") {
    throw new Error("ASSESSMENT_LLM_PROVIDER must be 'openai-compatible' or 'openai'");
  }

  const apiKey = process.env.ASSESSMENT_LLM_API_KEY?.trim();
  const model = process.env.ASSESSMENT_LLM_MODEL?.trim();
  if (!apiKey || !model) {
    throw new Error("ASSESSMENT_LLM_API_KEY and ASSESSMENT_LLM_MODEL are required when ASSESSMENT_LLM_PROVIDER is set");
  }

  return {
    provider: "openai-compatible",
    apiKey,
    baseUrl: process.env.ASSESSMENT_LLM_BASE_URL?.trim() || "https://api.openai.com/v1",
    model,
  };
}
