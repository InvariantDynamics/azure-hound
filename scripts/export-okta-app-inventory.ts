import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { loadWorkspaceEnv } from "./load-env.mjs";

loadWorkspaceEnv(import.meta.url);

type JsonObject = Record<string, unknown>;

type ExportOptions = {
  readonly outRoot: string;
  readonly includeGroups: boolean;
  readonly includeUserCounts: boolean;
  readonly includeUsers: boolean;
  readonly assignmentConcurrency: number;
};

type OktaConfig = {
  readonly orgUrl: string;
  readonly token: string;
  readonly authorizationMode: string;
};

type PartialOktaConfig = {
  orgUrl?: string;
  token?: string;
  authorizationMode?: string;
};

type OktaApplicationSummary = {
  readonly id: string;
  readonly label: string;
  readonly name: string;
  readonly status: string;
  readonly signOnMode: string;
  readonly created: string;
  readonly lastUpdated: string;
  readonly accessibilitySelfService: string;
  readonly visibilityHideWeb: string;
  readonly visibilityHideMobile: string;
  readonly loginInitiatedBy: string;
  readonly oauthClientId: string;
  readonly oauthGrantTypes: string;
  readonly oauthResponseTypes: string;
  readonly samlAcsUrls: string;
  readonly groupAssignmentCount: number | "";
  readonly userAssignmentCount: number | "";
  readonly assignmentErrorCount: number;
  readonly reviewFocus: string;
  readonly oktaAdminUrl: string;
};

type SoftwareReviewRegisterRow = {
  readonly source: string;
  readonly reviewWave: string;
  readonly reviewStatus: string;
  readonly applicationName: string;
  readonly oktaAppId: string;
  readonly oktaAppKey: string;
  readonly oktaStatus: string;
  readonly signOnMode: string;
  readonly assignedGroups: number | "";
  readonly assignedUsers: number | "";
  readonly reviewFocus: string;
  readonly securityReviewSeed: string;
  readonly bcdrReviewSeed: string;
  readonly businessOwner: string;
  readonly technicalOwner: string;
  readonly businessProcess: string;
  readonly dataClassification: string;
  readonly criticality: string;
  readonly deploymentModel: string;
  readonly adminModel: string;
  readonly mfaConditionalAccessPosture: string;
  readonly loggingAlertCoverage: string;
  readonly vendorSupportPath: string;
  readonly bcdrDependency: string;
  readonly rto: string;
  readonly rpo: string;
  readonly manualWorkaround: string;
  readonly backupExportRecoveryEvidence: string;
  readonly tabletopScenarioRelevance: string;
  readonly evidenceNotes: string;
  readonly actionOwner: string;
  readonly targetDate: string;
  readonly oktaAdminUrl: string;
};

type ApplicationAssignments = {
  readonly groups: Record<string, unknown[]>;
  readonly users: Record<string, unknown[]>;
  readonly userCounts: Record<string, number>;
  readonly errors: readonly AssignmentCollectionError[];
};

type AssignmentCollectionError = {
  readonly appId: string;
  readonly target: "groups" | "users";
  readonly message: string;
};

type AssignmentTask = {
  readonly appId: string;
  readonly target: "groups" | "users";
  readonly path: string;
};

const SENSITIVE_KEY_PATTERN = /(secret|password|token|private.?key|client_secret|assertion|credential)/i;

function parseArgs(argv: readonly string[]): ExportOptions {
  let outRoot = process.env.OKTA_APP_INVENTORY_OUTPUT_ROOT ?? "audit-output";
  let includeGroups = true;
  let includeUserCounts = false;
  let includeUsers = false;
  let assignmentConcurrency = Number(process.env.OKTA_APP_ASSIGNMENT_CONCURRENCY ?? 8);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    if (arg === "--out") {
      const value = argv[i + 1];
      if (!value) {
        throw new Error("--out requires a directory path");
      }
      outRoot = value;
      i += 1;
      continue;
    }
    if (arg === "--no-groups") {
      includeGroups = false;
      continue;
    }
    if (arg === "--include-user-counts") {
      includeUserCounts = true;
      continue;
    }
    if (arg === "--include-users") {
      includeUsers = true;
      includeUserCounts = true;
      continue;
    }
    if (arg === "--assignment-concurrency") {
      const value = Number(argv[i + 1]);
      if (!Number.isInteger(value) || value < 1 || value > 20) {
        throw new Error("--assignment-concurrency requires an integer from 1 to 20");
      }
      assignmentConcurrency = value;
      i += 1;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!Number.isInteger(assignmentConcurrency) || assignmentConcurrency < 1 || assignmentConcurrency > 20) {
    throw new Error("OKTA_APP_ASSIGNMENT_CONCURRENCY must be an integer from 1 to 20");
  }

  return {
    outRoot,
    includeGroups,
    includeUserCounts,
    includeUsers,
    assignmentConcurrency,
  };
}

function printHelp(): void {
  console.log(`Export Okta application inventory for software and security review.

Usage:
  npm run okta:inventory -- [options]

Options:
  --out <dir>              Output root directory. Default: audit-output
  --no-groups              Skip application group-assignment collection.
  --include-user-counts    Count assigned application users without writing user records.
  --include-users          Write sanitized application-user records. Contains identity data.
  --assignment-concurrency <n>
                           Per-app assignment request concurrency. Default: 8. Max: 20.
  -h, --help               Show this help.

Required environment:
  OKTA_CLIENT_ORGURL       Example: https://example.okta.com
  OKTA_CLIENT_TOKEN        Okta API token. Do not commit it.

Optional environment:
  OKTA_CLIENT_AUTHORIZATIONMODE  Default: SSWS

Also supported:
  ~/.okta/okta.yaml
  .okta.yaml
`);
}

function readOktaConfig(): OktaConfig {
  const fileConfig = {
    ...readOktaConfigFile(path.join(homedir(), ".okta", "okta.yaml")),
    ...readOktaConfigFile(path.resolve(process.cwd(), ".okta.yaml")),
  };
  const rawOrgUrl = process.env.OKTA_CLIENT_ORGURL?.trim() || fileConfig.orgUrl?.trim();
  const token = process.env.OKTA_CLIENT_TOKEN?.trim() || fileConfig.token?.trim();
  const authorizationMode = process.env.OKTA_CLIENT_AUTHORIZATIONMODE?.trim() || fileConfig.authorizationMode?.trim() || "SSWS";

  if (!rawOrgUrl) {
    throw new Error("OKTA_CLIENT_ORGURL or okta.client.orgUrl is required.");
  }
  if (!token) {
    throw new Error("OKTA_CLIENT_TOKEN or okta.client.token is required.");
  }

  const parsed = new URL(rawOrgUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("OKTA_CLIENT_ORGURL must use https.");
  }
  parsed.pathname = "";
  parsed.search = "";
  parsed.hash = "";

  return {
    orgUrl: parsed.toString().replace(/\/$/, ""),
    token,
    authorizationMode,
  };
}

function readOktaConfigFile(filePath: string): PartialOktaConfig {
  if (!existsSync(filePath)) {
    return {};
  }
  return parseOktaClientYaml(readFileSync(filePath, "utf8"));
}

function parseOktaClientYaml(input: string): PartialOktaConfig {
  const config: PartialOktaConfig = {};
  let oktaIndent = -1;
  let clientIndent = -1;
  let inOkta = false;
  let inClient = false;

  for (const line of input.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) {
      continue;
    }

    const match = line.match(/^(\s*)([A-Za-z][A-Za-z0-9_-]*):(?:\s*(.*))?$/);
    if (!match) {
      continue;
    }

    const indent = match[1].length;
    const key = match[2];
    const value = cleanYamlScalar(match[3] ?? "");

    if (inClient && indent <= clientIndent) {
      inClient = false;
    }
    if (inOkta && indent <= oktaIndent) {
      inOkta = false;
      inClient = false;
    }

    if (key === "okta") {
      inOkta = true;
      oktaIndent = indent;
      continue;
    }
    if (inOkta && key === "client") {
      inClient = true;
      clientIndent = indent;
      continue;
    }
    if (!inClient) {
      continue;
    }

    if (key === "orgUrl") {
      config.orgUrl = value;
    }
    if (key === "token") {
      config.token = value;
    }
    if (key === "authorizationMode") {
      config.authorizationMode = value;
    }
  }

  return config;
}

function cleanYamlScalar(value: string): string {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed.replace(/\s+#.*$/, "");
}

async function fetchOktaJson(url: string, config: OktaConfig): Promise<Response> {
  let attempt = 0;
  while (true) {
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        authorization: `${config.authorizationMode} ${config.token}`,
      },
    });

    if (response.status !== 429 || attempt >= 4) {
      return response;
    }

    attempt += 1;
    const reset = Number(response.headers.get("x-rate-limit-reset"));
    const waitMs = Number.isFinite(reset) ? Math.max(reset * 1000 - Date.now(), 1_000) : 2 ** attempt * 1_000;
    await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 30_000)));
  }
}

async function listOktaCollection<T extends unknown>(config: OktaConfig, pathOrUrl: string): Promise<T[]> {
  const items: T[] = [];
  let nextUrl = pathOrUrl.startsWith("http") ? pathOrUrl : `${config.orgUrl}${pathOrUrl}`;

  while (nextUrl) {
    const response = await fetchOktaJson(nextUrl, config);
    const body = await response.text();

    if (!response.ok) {
      throw new Error(`Okta request failed: ${response.status} ${response.statusText} ${redactErrorBody(body)}`);
    }

    const page = body.trim().length > 0 ? JSON.parse(body) : [];
    if (!Array.isArray(page)) {
      throw new Error(`Expected Okta list response array for ${nextUrl}`);
    }

    items.push(...(page as T[]));
    nextUrl = parseNextLink(response.headers.get("link"));
  }

  return items;
}

function parseNextLink(linkHeader: string | null): string {
  if (!linkHeader) {
    return "";
  }

  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match?.[1]) {
      return match[1];
    }
  }

  return "";
}

function redactErrorBody(body: string): string {
  if (!body.trim()) {
    return "";
  }
  return body.replace(/[A-Za-z0-9_-]{20,}/g, "[redacted]");
}

function sanitizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJson(item));
  }
  if (value && typeof value === "object") {
    const sanitized: JsonObject = {};
    for (const [key, child] of Object.entries(value as JsonObject)) {
      sanitized[key] = SENSITIVE_KEY_PATTERN.test(key) ? "[redacted]" : sanitizeJson(child);
    }
    return sanitized;
  }
  return value;
}

function getObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {};
}

function getString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getBooleanString(value: unknown): string {
  return typeof value === "boolean" ? String(value) : "";
}

function getStringList(value: unknown): string {
  return Array.isArray(value) ? value.map((item) => String(item)).sort().join("; ") : "";
}

function summarizeApplication(app: JsonObject, assignments: ApplicationAssignments, orgUrl: string): OktaApplicationSummary {
  const settings = getObject(app.settings);
  const credentials = getObject(app.credentials);
  const oauthClient = getObject(credentials.oauthClient);
  const accessibility = getObject(app.accessibility);
  const visibility = getObject(app.visibility);
  const visibilityHide = getObject(visibility.hide);
  const saml = getObject(settings.signOn);
  const appId = getString(app.id);
  const signOnMode = getString(app.signOnMode);
  const status = getString(app.status);
  const assignmentErrorCount = assignments.errors.filter((error) => error.appId === appId).length;

  return {
    id: appId,
    label: getString(app.label),
    name: getString(app.name),
    status,
    signOnMode,
    created: getString(app.created),
    lastUpdated: getString(app.lastUpdated),
    accessibilitySelfService: getBooleanString(accessibility.selfService),
    visibilityHideWeb: getBooleanString(visibilityHide.web),
    visibilityHideMobile: getBooleanString(visibilityHide.iOS) || getBooleanString(visibilityHide.mobile),
    loginInitiatedBy: getString(settings.loginInitiatedBy),
    oauthClientId: getString(oauthClient.client_id),
    oauthGrantTypes: getStringList(oauthClient.grant_types),
    oauthResponseTypes: getStringList(oauthClient.response_types),
    samlAcsUrls: collectSamlAcsUrls(saml).join("; "),
    groupAssignmentCount: assignments.groups[appId]?.length ?? "",
    userAssignmentCount: assignments.userCounts[appId] ?? "",
    assignmentErrorCount,
    reviewFocus: classifyReviewFocus(status, signOnMode),
    oktaAdminUrl: appId ? `${orgUrl}/admin/app/${appId}` : "",
  };
}

function collectSamlAcsUrls(signOnSettings: JsonObject): string[] {
  const urls = new Set<string>();
  const acsEndpoints = signOnSettings.acsEndpoints;
  if (Array.isArray(acsEndpoints)) {
    for (const endpoint of acsEndpoints) {
      const url = getString(getObject(endpoint).url);
      if (url) {
        urls.add(url);
      }
    }
  }
  const ssoAcsUrl = getString(signOnSettings.ssoAcsUrl);
  if (ssoAcsUrl) {
    urls.add(ssoAcsUrl);
  }
  return Array.from(urls).sort();
}

function classifyReviewFocus(status: string, signOnMode: string): string {
  if (status && status !== "ACTIVE") {
    return "Decommission validation: confirm owner, remove assignments, and archive evidence if unused.";
  }
  if (["BASIC_AUTH", "BROWSER_PLUGIN", "SECURE_PASSWORD_STORE"].includes(signOnMode)) {
    return "High-risk legacy auth: review credential custody, MFA, password rotation, and replacement path.";
  }
  if (signOnMode === "OPENID_CONNECT") {
    return "OIDC review: validate grants, redirect URIs, scopes, client secret rotation, and admin ownership.";
  }
  if (signOnMode === "SAML_2_0") {
    return "SAML review: validate ACS/entity IDs, signing cert lifecycle, attribute release, and assignments.";
  }
  if (signOnMode === "BOOKMARK") {
    return "Bookmark/external app review: confirm business owner, vendor criticality, and recovery path.";
  }
  return "General SaaS review: confirm owner, business process, data class, logging, and recovery posture.";
}

function renderCsv(rows: readonly OktaApplicationSummary[]): string {
  const headers: readonly (keyof OktaApplicationSummary)[] = [
    "id",
    "label",
    "name",
    "status",
    "signOnMode",
    "created",
    "lastUpdated",
    "accessibilitySelfService",
    "visibilityHideWeb",
    "visibilityHideMobile",
    "loginInitiatedBy",
    "oauthClientId",
    "oauthGrantTypes",
    "oauthResponseTypes",
    "samlAcsUrls",
    "groupAssignmentCount",
    "userAssignmentCount",
    "assignmentErrorCount",
    "reviewFocus",
    "oktaAdminUrl",
  ];

  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
  ].join("\n");
}

function renderSoftwareReviewRegisterCsv(rows: readonly OktaApplicationSummary[]): string {
  const registerRows = rows.map(buildSoftwareReviewRegisterRow);
  const headers: readonly (keyof SoftwareReviewRegisterRow)[] = [
    "source",
    "reviewWave",
    "reviewStatus",
    "applicationName",
    "oktaAppId",
    "oktaAppKey",
    "oktaStatus",
    "signOnMode",
    "assignedGroups",
    "assignedUsers",
    "reviewFocus",
    "securityReviewSeed",
    "bcdrReviewSeed",
    "businessOwner",
    "technicalOwner",
    "businessProcess",
    "dataClassification",
    "criticality",
    "deploymentModel",
    "adminModel",
    "mfaConditionalAccessPosture",
    "loggingAlertCoverage",
    "vendorSupportPath",
    "bcdrDependency",
    "rto",
    "rpo",
    "manualWorkaround",
    "backupExportRecoveryEvidence",
    "tabletopScenarioRelevance",
    "evidenceNotes",
    "actionOwner",
    "targetDate",
    "oktaAdminUrl",
  ];

  return [
    headers.join(","),
    ...registerRows.map((row) => headers.map((header) => csvCell(row[header])).join(",")),
  ].join("\n");
}

function buildSoftwareReviewRegisterRow(row: OktaApplicationSummary): SoftwareReviewRegisterRow {
  return {
    source: "okta",
    reviewWave: classifyReviewWave(row),
    reviewStatus: "not-started",
    applicationName: row.label || row.name || row.id,
    oktaAppId: row.id,
    oktaAppKey: row.name,
    oktaStatus: row.status,
    signOnMode: row.signOnMode,
    assignedGroups: row.groupAssignmentCount,
    assignedUsers: row.userAssignmentCount,
    reviewFocus: row.reviewFocus,
    securityReviewSeed: securityReviewSeed(row),
    bcdrReviewSeed: bcdrReviewSeed(row),
    businessOwner: "",
    technicalOwner: "",
    businessProcess: "",
    dataClassification: "",
    criticality: "",
    deploymentModel: "saas-or-external-app",
    adminModel: "",
    mfaConditionalAccessPosture: "",
    loggingAlertCoverage: "",
    vendorSupportPath: "",
    bcdrDependency: "",
    rto: "",
    rpo: "",
    manualWorkaround: "",
    backupExportRecoveryEvidence: "",
    tabletopScenarioRelevance: "",
    evidenceNotes: "",
    actionOwner: "",
    targetDate: "",
    oktaAdminUrl: row.oktaAdminUrl,
  };
}

function classifyReviewWave(row: OktaApplicationSummary): string {
  const assignedUsers = typeof row.userAssignmentCount === "number" ? row.userAssignmentCount : 0;
  if (row.status && row.status !== "ACTIVE") {
    return "decommission-validation";
  }
  if (row.reviewFocus.startsWith("High-risk")) {
    return "wave-1-legacy-auth";
  }
  if (assignedUsers >= 2_000) {
    return "wave-1-broad-assignment";
  }
  if (["OPENID_CONNECT", "SAML_2_0", "SAML_1_1"].includes(row.signOnMode)) {
    return "wave-2-federated-access";
  }
  return "wave-3-owner-bcdr-review";
}

function securityReviewSeed(row: OktaApplicationSummary): string {
  if (row.status && row.status !== "ACTIVE") {
    return "Confirm this app is unused, remove remaining assignments, and preserve decommission evidence.";
  }
  if (row.reviewFocus.startsWith("High-risk")) {
    return "Review credential custody, shared-password exposure, MFA enforcement, password rotation, and migration to SSO.";
  }
  if (row.signOnMode === "OPENID_CONNECT") {
    return "Validate grants, redirect URIs, scopes, client secret rotation, admin ownership, and app assignment model.";
  }
  if (["SAML_2_0", "SAML_1_1"].includes(row.signOnMode)) {
    return "Validate ACS/entity IDs, signing certificate lifecycle, attribute release, app assignments, and vendor metadata owner.";
  }
  if (row.signOnMode === "BOOKMARK") {
    return "Confirm this shortcut represents real software ownership, vendor risk, access control, and BCDR dependency.";
  }
  return "Confirm owner, access model, admin model, logging, data class, vendor path, and security monitoring.";
}

function bcdrReviewSeed(row: OktaApplicationSummary): string {
  const assignedUsers = typeof row.userAssignmentCount === "number" ? row.userAssignmentCount : 0;
  if (row.status && row.status !== "ACTIVE") {
    return "If decommissioned, document replacement system and remove from BCDR scope.";
  }
  if (assignedUsers >= 2_000) {
    return "Map supported business services, outage impact, vendor escalation, RTO/RPO, manual workaround, and recovery communications.";
  }
  if (row.signOnMode === "BOOKMARK") {
    return "Confirm whether this external service is critical and whether it has an outage workaround or vendor escalation path.";
  }
  return "Capture business process, criticality, recovery owner, RTO/RPO, data export or backup path, and degraded-mode procedure.";
}

function csvCell(value: unknown): string {
  const raw = value === undefined || value === null ? "" : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function renderReviewBacklog(rows: readonly OktaApplicationSummary[], generatedAt: string): string {
  const active = rows.filter((row) => row.status === "ACTIVE").length;
  const inactive = rows.length - active;
  const bySignOnMode = countBy(rows, (row) => row.signOnMode || "unknown");
  const highRisk = rows.filter((row) => row.reviewFocus.startsWith("High-risk"));

  return [
    "# Okta Application Review Backlog",
    "",
    `Generated: ${generatedAt}`,
    "",
    "## Summary",
    "",
    `- Total applications: ${rows.length}`,
    `- Active applications: ${active}`,
    `- Non-active applications: ${inactive}`,
    `- High-risk legacy auth candidates: ${highRisk.length}`,
    "",
    "## Sign-On Modes",
    "",
    ...Object.entries(bySignOnMode)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mode, count]) => `- ${mode}: ${count}`),
    "",
    "## First Review Wave",
    "",
    "| Application | Status | Sign-on | Groups | Users | Errors | Focus |",
    "| --- | --- | --- | ---: | ---: | ---: | --- |",
    ...rows
      .slice()
      .sort(compareReviewPriority)
      .slice(0, 50)
      .map((row) => `| ${mdCell(row.label || row.name || row.id)} | ${mdCell(row.status)} | ${mdCell(row.signOnMode)} | ${row.groupAssignmentCount} | ${row.userAssignmentCount} | ${row.assignmentErrorCount} | ${mdCell(row.reviewFocus)} |`),
    "",
    "## Review Fields To Complete",
    "",
    "- business owner",
    "- technical owner",
    "- business process supported",
    "- data classification",
    "- criticality",
    "- admin model",
    "- MFA and conditional access posture",
    "- logging and alert coverage",
    "- vendor support path",
    "- BCDR dependency, RTO, RPO, and manual workaround",
    "",
  ].join("\n");
}

function countBy<T>(items: readonly T[], keyFn: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const key = keyFn(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function compareReviewPriority(a: OktaApplicationSummary, b: OktaApplicationSummary): number {
  return reviewPriority(a) - reviewPriority(b) || a.label.localeCompare(b.label);
}

function reviewPriority(row: OktaApplicationSummary): number {
  if (row.reviewFocus.startsWith("High-risk")) {
    return 0;
  }
  if (row.status === "ACTIVE" && row.signOnMode === "OPENID_CONNECT") {
    return 1;
  }
  if (row.status === "ACTIVE" && row.signOnMode === "SAML_2_0") {
    return 2;
  }
  if (row.status === "ACTIVE") {
    return 3;
  }
  return 4;
}

function mdCell(value: unknown): string {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

async function collectAssignments(config: OktaConfig, appIds: readonly string[], options: ExportOptions): Promise<ApplicationAssignments> {
  const groups: Record<string, unknown[]> = {};
  const users: Record<string, unknown[]> = {};
  const userCounts: Record<string, number> = {};
  const errors: AssignmentCollectionError[] = [];
  const tasks: AssignmentTask[] = [];

  for (const appId of appIds) {
    if (options.includeGroups) {
      tasks.push({
        appId,
        target: "groups",
        path: `/api/v1/apps/${encodeURIComponent(appId)}/groups?limit=200`,
      });
    }
    if (options.includeUserCounts) {
      tasks.push({
        appId,
        target: "users",
        path: `/api/v1/apps/${encodeURIComponent(appId)}/users?limit=200`,
      });
    }
  }

  let completed = 0;
  await runBounded(tasks, options.assignmentConcurrency, async (task) => {
    try {
      const records = await listOktaCollection(config, task.path);
      if (task.target === "groups") {
        groups[task.appId] = records;
      } else {
        userCounts[task.appId] = records.length;
        if (options.includeUsers) {
          users[task.appId] = records;
        }
      }
    } catch (error) {
      errors.push({
        appId: task.appId,
        target: task.target,
        message: error instanceof Error ? error.message : "Unknown assignment collection error",
      });
    } finally {
      completed += 1;
      if (tasks.length > 0 && (completed % 25 === 0 || completed === tasks.length)) {
        console.log(`Assignment enrichment: ${completed}/${tasks.length}`);
      }
    }
  });

  return { groups, users, userCounts, errors };
}

async function runBounded<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const item = items[nextIndex];
      nextIndex += 1;
      await worker(item);
    }
  });
  await Promise.all(workers);
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const config = readOktaConfig();
  const generatedAt = new Date().toISOString();
  const timestamp = generatedAt.replace(/[:]/g, "-");
  const outputDir = path.resolve(process.cwd(), options.outRoot, `okta-app-inventory-${timestamp}`);

  await mkdir(outputDir, { recursive: true });

  console.log("Collecting Okta applications...");
  const applications = await listOktaCollection<JsonObject>(config, "/api/v1/apps?limit=200&includeNonDeleted=true");
  const appIds = applications.map((app) => getString(app.id)).filter(Boolean);

  console.log(`Applications: ${applications.length}`);
  if (options.includeGroups || options.includeUserCounts) {
    console.log(`Assignment enrichment concurrency: ${options.assignmentConcurrency}`);
  }
  const assignments = await collectAssignments(config, appIds, options);
  const summaries = applications
    .map((app) => summarizeApplication(app, assignments, config.orgUrl))
    .sort(compareReviewPriority);

  await writeFile(path.join(outputDir, "applications.raw.json"), `${JSON.stringify(sanitizeJson(applications), null, 2)}\n`);
  await writeFile(path.join(outputDir, "applications.review.csv"), `${renderCsv(summaries)}\n`);
  await writeFile(path.join(outputDir, "applications.review.json"), `${JSON.stringify(summaries, null, 2)}\n`);
  await writeFile(path.join(outputDir, "software-review-register.csv"), `${renderSoftwareReviewRegisterCsv(summaries)}\n`);
  await writeFile(path.join(outputDir, "review-backlog.md"), renderReviewBacklog(summaries, generatedAt));

  if (options.includeGroups) {
    await writeFile(path.join(outputDir, "application-groups.raw.json"), `${JSON.stringify(sanitizeJson(assignments.groups), null, 2)}\n`);
  }
  if (options.includeUsers) {
    await writeFile(path.join(outputDir, "application-users.raw.json"), `${JSON.stringify(sanitizeJson(assignments.users), null, 2)}\n`);
  }
  if (assignments.errors.length > 0) {
    await writeFile(path.join(outputDir, "application-assignment-errors.json"), `${JSON.stringify(assignments.errors, null, 2)}\n`);
  }

  const manifest = {
    generatedAt,
    orgHost: new URL(config.orgUrl).hostname,
    source: "okta-management-api",
    cliCompatibleEnv: ["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_TOKEN", "OKTA_CLIENT_AUTHORIZATIONMODE"],
    includeGroups: options.includeGroups,
    includeUserCounts: options.includeUserCounts,
    includeUsers: options.includeUsers,
    assignmentConcurrency: options.assignmentConcurrency,
    assignmentErrorCount: assignments.errors.length,
    applicationCount: applications.length,
    outputDir,
    files: [
      "applications.raw.json",
      "applications.review.csv",
      "applications.review.json",
      "software-review-register.csv",
      "review-backlog.md",
      ...(options.includeGroups ? ["application-groups.raw.json"] : []),
      ...(options.includeUsers ? ["application-users.raw.json"] : []),
      ...(assignments.errors.length > 0 ? ["application-assignment-errors.json"] : []),
    ],
  };
  await writeFile(path.join(outputDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`Okta application inventory: ${outputDir}`);
  console.log(`Review CSV: ${path.join(outputDir, "applications.review.csv")}`);
  console.log(`Software review register: ${path.join(outputDir, "software-review-register.csv")}`);
  console.log(`Review backlog: ${path.join(outputDir, "review-backlog.md")}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
