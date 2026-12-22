import type {
  RemediationDisposition,
  RemediationPriority,
  SecurityFinding,
  SecurityRemediationItem,
} from "@threat-hound/contracts";
import { parseArmId } from "./arm.js";

type Template = {
  disposition: RemediationDisposition;
  priority: RemediationPriority;
  summary: string;
  rationale: string;
  azCliSteps: string[];
  validationSteps: string[];
};

export function buildSecurityRemediationItem(finding: SecurityFinding): SecurityRemediationItem {
  const resourceType = inferResourceType(finding);
  const template = buildTemplate(finding, resourceType);

  return {
    id: `${finding.id}:remediation`,
    findingId: finding.id,
    subscriptionId: finding.subscriptionId.toLowerCase(),
    resourceId: finding.resourceId,
    resourceGroup: finding.resourceGroup?.toLowerCase() ?? null,
    resourceName: finding.resourceName ?? null,
    resourceType,
    category: finding.category,
    severity: finding.severity,
    priority: template.priority,
    disposition: template.disposition,
    title: finding.title,
    summary: template.summary,
    rationale: template.rationale,
    recommendation: finding.recommendation,
    playbookSlug: slugify(
      [finding.resourceGroup, finding.resourceName, finding.category, finding.title].filter(Boolean).join("-"),
    ),
    azCliSteps: template.azCliSteps,
    validationSteps: template.validationSteps,
  };
}

export function renderSecurityRemediationPlaybook(item: SecurityRemediationItem): string {
  const header = [
    `# ${item.title}`,
    "",
    `- Finding ID: ${item.findingId}`,
    `- Priority: ${item.priority}`,
    `- Disposition: ${item.disposition}`,
    `- Subscription: ${item.subscriptionId}`,
    `- Resource Group: ${item.resourceGroup ?? "n/a"}`,
    `- Resource Name: ${item.resourceName ?? "n/a"}`,
    `- Resource Type: ${item.resourceType ?? "n/a"}`,
    `- Category: ${item.category}`,
    `- Severity: ${item.severity}`,
    "",
    "## Summary",
    "",
    item.summary,
    "",
    "## Why This Action Exists",
    "",
    item.rationale,
  ];

  const recommendationSection = item.recommendation
    ? ["", "## Recommendation From Finding", "", item.recommendation]
    : [];

  const remediationSection =
    item.azCliSteps.length > 0
      ? [
          "",
          item.disposition === "Ready" ? "## Remediation Steps" : "## Investigation Steps",
          "",
          "```bash",
          ...item.azCliSteps,
          "```",
        ]
      : [
          "",
          "## Investigation Steps",
          "",
          "No safe generic `az` remediation command is available for this item. Escalate for manual investigation.",
        ];

  const validationSection =
    item.validationSteps.length > 0
      ? ["", "## Validation", "", "```bash", ...item.validationSteps, "```"]
      : [];

  const escalationSection =
    item.disposition === "ResearchRequired"
      ? [
          "",
          "## Escalation",
          "",
          "This item should be treated as high priority for research before any production change is applied.",
        ]
      : [];

  return [
    ...header,
    ...recommendationSection,
    ...remediationSection,
    ...validationSection,
    ...escalationSection,
    "",
  ].join("\n");
}

function buildTemplate(finding: SecurityFinding, resourceType: string | null): Template {
  const metadata = finding.metadata ?? {};
  const subscriptionStep = `az account set --subscription "${finding.subscriptionId}"`;
  const resourceStep = finding.resourceId
    ? `az resource show --ids "${finding.resourceId}" -o json`
    : "";

  if (
    finding.category === "NetworkExposure" &&
    resourceType === "microsoft.network/networksecuritygroups" &&
    finding.resourceGroup &&
    finding.resourceName
  ) {
    const ruleName = metadataValue(metadata.ruleName) ?? extractRuleNameFromTitle(finding.title);
    const ruleNameArg = ruleName ? ` --name "${ruleName}"` : "";
    return {
      disposition: "Ready",
      priority: finding.severity === "High" || finding.severity === "Critical" ? "High" : "Medium",
      summary: `Restrict or remove the internet-exposed NSG rule${ruleName ? ` \`${ruleName}\`` : ""} on \`${finding.resourceName}\`.`,
      rationale:
        "Inbound NSG rules that allow Internet or 0.0.0.0/0 traffic materially expand the attack surface. Tighten the source ranges or remove the rule if it is no longer required.",
      azCliSteps: compact([
        subscriptionStep,
        `az network nsg rule show --resource-group "${finding.resourceGroup}" --nsg-name "${finding.resourceName}"${ruleNameArg} -o json`,
        `az network nsg rule update --resource-group "${finding.resourceGroup}" --nsg-name "${finding.resourceName}"${ruleNameArg} --source-address-prefixes "<approved-cidr>"`,
        `# If the rule is no longer needed, remove it instead of narrowing it`,
        `# az network nsg rule delete --resource-group "${finding.resourceGroup}" --nsg-name "${finding.resourceName}"${ruleNameArg}`,
      ]),
      validationSteps: compact([
        subscriptionStep,
        `az network nsg rule show --resource-group "${finding.resourceGroup}" --nsg-name "${finding.resourceName}"${ruleNameArg} --query "{name:name,source:sourceAddressPrefix,sources:sourceAddressPrefixes,access:access}" -o yaml`,
      ]),
    };
  }

  if (
    finding.category === "LegacyTls" &&
    resourceType === "microsoft.storage/storageaccounts" &&
    finding.resourceGroup &&
    finding.resourceName
  ) {
    return {
      disposition: "Ready",
      priority: "High",
      summary: `Raise the minimum TLS version on storage account \`${finding.resourceName}\` to TLS 1.2.`,
      rationale:
        "Legacy TLS permits deprecated protocol negotiation and should be disabled. Azure CLI still exposes the setting, but TLS1_0 and TLS1_1 are retired and should not remain configured.",
      azCliSteps: [
        subscriptionStep,
        `az storage account update --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --min-tls-version TLS1_2 --https-only true`,
      ],
      validationSteps: [
        subscriptionStep,
        `az storage account show --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --query "{minimumTlsVersion:minimumTlsVersion,httpsOnly:httpsOnly}" -o yaml`,
      ],
    };
  }

  if (
    finding.category === "PublicAccess" &&
    resourceType === "microsoft.storage/storageaccounts" &&
    finding.resourceGroup &&
    finding.resourceName
  ) {
    const blobAccess = finding.title.toLowerCase().includes("blob access");
    return {
      disposition: "Ready",
      priority: finding.severity === "High" ? "High" : "Medium",
      summary: blobAccess
        ? `Disable anonymous blob access on storage account \`${finding.resourceName}\`.`
        : `Disable public network access on storage account \`${finding.resourceName}\`.`,
      rationale: blobAccess
        ? "Blob-level anonymous access can expose data externally. Disable the account-level setting unless a documented exception exists."
        : "Public network access leaves the storage account reachable from the public internet. Prefer private endpoints and explicit firewall controls.",
      azCliSteps: [
        subscriptionStep,
        blobAccess
          ? `az storage account update --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --allow-blob-public-access false`
          : `az storage account update --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --public-network-access Disabled`,
      ],
      validationSteps: [
        subscriptionStep,
        `az storage account show --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --query "{publicNetworkAccess:publicNetworkAccess,allowBlobPublicAccess:allowBlobPublicAccess}" -o yaml`,
      ],
    };
  }

  if (
    finding.category === "PublicAccess" &&
    resourceType === "microsoft.keyvault/vaults" &&
    finding.resourceGroup &&
    finding.resourceName
  ) {
    return {
      disposition: "Ready",
      priority: "High",
      summary: `Disable public network access on Key Vault \`${finding.resourceName}\` and enforce network denial by default.`,
      rationale:
        "Key Vault public exposure materially increases credential and secret attack paths. Use private endpoints and deny unmatched public traffic.",
      azCliSteps: [
        subscriptionStep,
        `az keyvault update --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --public-network-access Disabled --default-action Deny --bypass None`,
      ],
      validationSteps: [
        subscriptionStep,
        `az keyvault show --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --query "{publicNetworkAccess:properties.publicNetworkAccess,defaultAction:properties.networkAcls.defaultAction,bypass:properties.networkAcls.bypass}" -o yaml`,
      ],
    };
  }

  if (
    finding.category === "PublicAccess" &&
    resourceType === "microsoft.sql/servers" &&
    finding.resourceGroup &&
    finding.resourceName
  ) {
    return {
      disposition: "Ready",
      priority: "High",
      summary: `Disable public network access on Azure SQL server \`${finding.resourceName}\`.`,
      rationale:
        "Azure SQL servers exposed over the public network should be converted to private connectivity where possible. This materially reduces internet-reachable attack surface.",
      azCliSteps: [
        subscriptionStep,
        `az sql server update --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --enable-public-network false`,
      ],
      validationSteps: [
        subscriptionStep,
        `az sql server show --resource-group "${finding.resourceGroup}" --name "${finding.resourceName}" --query "{publicNetworkAccess:publicNetworkAccess,minimalTlsVersion:minimalTlsVersion}" -o yaml`,
      ],
    };
  }

  return {
    disposition: "ResearchRequired",
    priority: "High",
    summary: finding.resourceName
      ? `No safe generic remediation command was generated for \`${finding.resourceName}\`.`
      : "No safe generic remediation command was generated for this finding.",
    rationale:
      "This finding either comes from Defender telemetry or targets a resource type without a narrowly scoped, deterministic Azure CLI fix in this tool. Treat it as high-priority research before making changes.",
    azCliSteps: compact([
      subscriptionStep,
      resourceStep,
    ]),
    validationSteps: [],
  };
}

function inferResourceType(finding: SecurityFinding): string | null {
  const typedMetadata = metadataValue(finding.metadata?.type);
  if (typedMetadata) {
    return typedMetadata.toLowerCase();
  }

  if (!finding.resourceId) {
    return null;
  }

  const parsed = parseArmId(finding.resourceId);
  if (!parsed?.providerNamespace || !parsed.resourceType) {
    return null;
  }

  return `${parsed.providerNamespace}/${parsed.resourceType}`.toLowerCase();
}

function metadataValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function extractRuleNameFromTitle(title: string): string | null {
  const parts = title.split(":");
  return parts.length > 1 ? parts.slice(1).join(":").trim() : null;
}

function compact(values: string[]): string[] {
  return values.filter(Boolean);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96) || "remediation-item";
}
