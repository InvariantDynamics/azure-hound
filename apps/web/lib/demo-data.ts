export const DEMO_CATALOG = {
  resourceGroups: {
    page: 1, pageSize: 25, totalCount: 6,
    items: [
      { subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-prod",    location: "eastus",       resourceCount: 47 },
      { subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-staging", location: "eastus2",      resourceCount: 22 },
      { subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "platform-shared",     location: "eastus",       resourceCount: 15 },
      { subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceGroup: "invariant-infra",     location: "westus2",      resourceCount: 31 },
      { subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceGroup: "invariant-monitoring",location: "westeurope",   resourceCount: 8  },
      { subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceGroup: "legacy-migration",    location: "centralus",    resourceCount: 12 },
    ],
  },
  resources: {
    page: 1, pageSize: 25, totalCount: 135,
    items: [
      { id: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Compute/virtualMachines/demo-api-vm-01", name: "demo-api-vm-01",        type: "Microsoft.Compute/virtualMachines",        location: "eastus",   subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-prod",    tags: [{ key: "env", value: "prod" }, { key: "team", value: "gis" }],    lastSeenAt: "2026-03-17T08:12:00Z" },
      { id: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Sql/servers/demo-sqlsrv-prod",            name: "demo-sqlsrv-prod",    type: "Microsoft.Sql/servers",                   location: "eastus",   subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-prod",    tags: [{ key: "env", value: "prod" }],                                   lastSeenAt: "2026-03-17T08:12:00Z" },
      { id: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Storage/storageAccounts/demostorprod",    name: "demostorprod",        type: "Microsoft.Storage/storageAccounts",       location: "eastus",   subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-prod",    tags: [{ key: "env", value: "prod" }, { key: "public", value: "true" }], lastSeenAt: "2026-03-17T08:12:00Z" },
      { id: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Network/virtualNetworks/demo-vnet-prod",  name: "demo-vnet-prod",      type: "Microsoft.Network/virtualNetworks",       location: "eastus",   subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-prod",    tags: [],                                                                lastSeenAt: "2026-03-17T08:12:00Z" },
      { id: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-staging/providers/Microsoft.Web/sites/demo-api-staging",           name: "demo-api-staging",    type: "Microsoft.Web/sites",                     location: "eastus2",  subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "demo-staging", tags: [{ key: "env", value: "staging" }],                                lastSeenAt: "2026-03-16T23:55:00Z" },
      { id: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/platform-shared/providers/Microsoft.KeyVault/vaults/inv-dyn-keyvault",         name: "inv-dyn-keyvault",    type: "Microsoft.KeyVault/vaults",               location: "eastus",   subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceGroup: "platform-shared",     tags: [{ key: "team", value: "platform" }],                              lastSeenAt: "2026-03-17T08:12:00Z" },
      { id: "/subscriptions/a1b2c3d4-0002-0002-0002-aabbccddeeff/resourceGroups/invariant-infra/providers/Microsoft.ContainerService/managedClusters/inv-aks", name: "inv-aks",             type: "Microsoft.ContainerService/managedClusters", location: "westus2", subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceGroup: "invariant-infra",     tags: [{ key: "env", value: "prod" }, { key: "k8s", value: "true" }],   lastSeenAt: "2026-03-17T08:12:00Z" },
      { id: "/subscriptions/a1b2c3d4-0002-0002-0002-aabbccddeeff/resourceGroups/invariant-monitoring/providers/Microsoft.OperationalInsights/workspaces/inv-law", name: "inv-law",          type: "Microsoft.OperationalInsights/workspaces",location: "westeurope",subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceGroup: "invariant-monitoring",tags: [{ key: "purpose", value: "monitoring" }],                         lastSeenAt: "2026-03-17T07:45:00Z" },
    ],
  },
};

export const DEMO_SECURITY = {
  securityOverview: {
    totalFindings: 83,
    criticalCount: 3,
    highCount: 11,
    mediumCount: 29,
    lowCount: 31,
    informationalCount: 9,
    activeAlerts: 4,
    unhealthyAssessments: 17,
    internetExposedResources: 3,
    publicAccessResources: 5,
    legacyTlsResources: 2,
    secureScorePercent: 51.3,
    subscriptions: [
      { subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", findingCount: 56, highOrCriticalCount: 9,  activeAlerts: 3, secureScorePercent: 48.7 },
      { subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", findingCount: 27, highOrCriticalCount: 5,  activeAlerts: 1, secureScorePercent: 56.1 },
    ],
  },
  securityFindings: {
    totalCount: 83,
    items: [
      { id: "f001", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Compute/virtualMachines/demo-api-vm-01", resourceGroup: "demo-prod",    resourceName: "demo-api-vm-01",     category: "Compute",    source: "DefenderForServers",   severity: "Critical", status: "Unhealthy", title: "VM JIT Network Access not enabled",            description: "Just-in-time network access is not configured.",                                           recommendation: "Enable JIT for all management ports on demo-api-vm-01.",                                  observedAt: "2026-03-17T06:00:00Z" },
      { id: "f002", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Storage/storageAccounts/demostorprod",    resourceGroup: "demo-prod",    resourceName: "demostorprod",       category: "Storage",    source: "DefenderForStorage",   severity: "Critical", status: "Unhealthy", title: "Storage account allows public blob access",    description: "Anonymous read access is enabled on one or more containers.",                               recommendation: "Set allowBlobPublicAccess=false on demostorprod.",                                        observedAt: "2026-03-17T06:00:00Z" },
      { id: "f003", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "demo-prod",    resourceName: null,                 category: "Network",    source: "DefenderForCloud",     severity: "Critical", status: "Unhealthy", title: "NSG allows unrestricted inbound SSH (22)",     description: "Security group permits 0.0.0.0/0 → port 22.",                                              recommendation: "Restrict SSH ingress to known management CIDRs only.",                                    observedAt: "2026-03-16T18:30:00Z" },
      { id: "f004", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Sql/servers/demo-sqlsrv-prod",            resourceGroup: "demo-prod",    resourceName: "demo-sqlsrv-prod",   category: "Data",       source: "DefenderForSQL",       severity: "High",     status: "Unhealthy", title: "SQL Server allows public network access",       description: "Public endpoint enabled; no VNet service endpoint restricts access.",                       recommendation: "Set publicNetworkAccess=Disabled and use private endpoint.",                               observedAt: "2026-03-17T06:00:00Z" },
      { id: "f005", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "demo-prod",    resourceName: null,                 category: "Identity",   source: "DefenderForCloud",     severity: "High",     status: "Unhealthy", title: "MFA not enabled for privileged accounts",       description: "One or more privileged Entra ID accounts lack MFA enforcement.",                            recommendation: "Enable Conditional Access MFA policy for all Global Administrator roles.",                observedAt: "2026-03-15T12:00:00Z" },
      { id: "f006", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "platform-shared",     resourceName: null,                 category: "AppService", source: "DefenderForAppService", severity: "High",     status: "Unhealthy", title: "App Service minimum TLS version below 1.2",    description: "Web app accepting TLS 1.0 or 1.1 connections.",                                             recommendation: "Set minTlsVersion=1.2 on all App Service instances.",                                     observedAt: "2026-03-17T06:00:00Z" },
      { id: "f007", subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "invariant-infra",     resourceName: null,                 category: "Containers", source: "DefenderForContainers", severity: "High",     status: "Unhealthy", title: "AKS cluster lacks Azure Policy add-on",         description: "Policy enforcement for Kubernetes is disabled.",                                            recommendation: "Enable the Azure Policy add-on for inv-aks and assign baseline pod security policies.",   observedAt: "2026-03-16T08:00:00Z" },
      { id: "f008", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "demo-staging", resourceName: null,                 category: "Logging",    source: "DefenderForCloud",     severity: "Medium",   status: "Unhealthy", title: "Diagnostic logs not enabled on Key Vault",      description: "Audit and access logs are not forwarded to a Log Analytics workspace.",                     recommendation: "Enable diagnostic settings on inv-dyn-keyvault targeting the inv-law workspace.",         observedAt: "2026-03-17T06:00:00Z" },
      { id: "f009", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "demo-prod",    resourceName: null,                 category: "Compute",    source: "DefenderForServers",   severity: "Medium",   status: "Unhealthy", title: "Endpoint protection not installed on VM",       description: "Microsoft Defender extension is missing from one or more VMs.",                             recommendation: "Deploy MDE extension via Azure Policy to all Compute VMs in the subscription.",           observedAt: "2026-03-17T06:00:00Z" },
      { id: "f010", subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "legacy-migration",    resourceName: null,                 category: "Governance", source: "DefenderForCloud",     severity: "Low",     status: "Unhealthy", title: "Resource lock not applied to critical resources","description": "No delete lock on legacy-migration resource group.",                                     recommendation: "Apply CanNotDelete lock to legacy-migration resource group.",                             observedAt: "2026-03-14T09:00:00Z" },
    ],
  },
};

export const DEMO_SRE = {
  sreOverview: {
    overallScore: 38.5,
    grade: "D",
    summary: "The environment exhibits significant observability and operational maturity gaps. Diagnostic coverage is critically low at 18%, with only 24 of 135 primary resources forwarding telemetry to a Log Analytics workspace. Alert coverage is minimal — 9 metric alert rules for 135 resources is insufficient for production-grade incident detection. Discovery run health is stable (14 runs in 7 days, 0 failures), but the absence of IaC and manual provisioning patterns means configuration drift is expected and undetected. Immediate priorities: expand diagnostic settings, define alert baselines per resource type, and adopt Terraform or Bicep for all future provisioning.",
    inventoryFreshnessScore: 72.0,
    observabilityFoundationScore: 18.5,
    alertingScore: 12.0,
    runHealthScore: 96.0,
    totalPrimaryResources: 135,
    monitoredResources: 24,
    diagnosticCoveragePercent: 17.8,
    logAnalyticsWorkspaces: 1,
    applicationInsightsComponents: 2,
    actionGroups: 3,
    metricAlerts: 9,
    queryAlerts: 2,
    dataCollectionRules: 4,
    latestDiscoveryAt: "2026-03-17T08:12:05Z",
    discoveryRuns7d: 14,
    failedDiscoveryRuns7d: 0,
    recommendations: [
      { priority: "Critical", title: "Expand diagnostic settings to all primary resources",       detail: "Only 18% of primary resources forward telemetry. Deploy Azure Policy initiative to enforce diagnostic settings at scale — target all VM, SQL, Storage, and Key Vault resources first."  },
      { priority: "High",     title: "Define and deploy metric alert baselines",                  detail: "9 metric alerts for 135 resources is critically insufficient. Define per-type alert templates for CPU, memory, disk, availability, and error rate. Deploy via Bicep or Terraform."      },
      { priority: "High",     title: "Adopt Infrastructure as Code for all provisioning",         detail: "No IaC evidence detected. All future resource provisioning must use Terraform or Bicep to prevent configuration drift and enable consistent security baseline enforcement."               },
      { priority: "Medium",   title: "Add Application Insights to all App Service workloads",    detail: "Only 2 Application Insights components detected. Instrument all App Service and Function App workloads for end-to-end distributed tracing and availability monitoring."                  },
      { priority: "Medium",   title: "Configure Log Analytics retention and data export",         detail: "Validate that inv-law retention is ≥ 90 days for compliance. Configure data export for long-term SIEM correlation."                                                                     },
    ],
  },
};

export const DEMO_RUNS = {
  jobRuns: {
    items: [
      { id: "e3f9a1b2-0001-0001-0001-ccddee112233", type: "resource-graph-discovery",  status: "succeeded",    subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-17T08:00:00Z", startedAt: "2026-03-17T08:00:04Z",  completedAt: "2026-03-17T08:11:51Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0002-0002-0002-ccddee112233", type: "resource-graph-discovery",  status: "succeeded",    subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", scheduledAt: "2026-03-17T08:00:00Z", startedAt: "2026-03-17T08:00:06Z",  completedAt: "2026-03-17T08:12:05Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0003-0003-0003-ccddee112233", type: "security-findings-sync",    status: "succeeded",    subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-17T06:00:00Z", startedAt: "2026-03-17T06:00:08Z",  completedAt: "2026-03-17T06:04:22Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0004-0004-0004-ccddee112233", type: "security-findings-sync",    status: "succeeded",    subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", scheduledAt: "2026-03-17T06:00:00Z", startedAt: "2026-03-17T06:00:09Z",  completedAt: "2026-03-17T06:05:11Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0005-0005-0005-ccddee112233", type: "resource-graph-discovery",  status: "succeeded",    subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-17T02:00:00Z", startedAt: "2026-03-17T02:00:05Z",  completedAt: "2026-03-17T02:11:38Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0006-0006-0006-ccddee112233", type: "cost-ingestion",            status: "failed",       subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-17T01:00:00Z", startedAt: "2026-03-17T01:00:12Z",  completedAt: "2026-03-17T01:00:44Z",  errorMessage: "BillingAccountNotFound: No billing account linked to subscription." },
      { id: "e3f9a1b2-0007-0007-0007-ccddee112233", type: "resource-graph-discovery",  status: "succeeded",    subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-16T20:00:00Z", startedAt: "2026-03-16T20:00:04Z",  completedAt: "2026-03-16T20:12:02Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0008-0008-0008-ccddee112233", type: "resource-graph-discovery",  status: "succeeded",    subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", scheduledAt: "2026-03-16T20:00:00Z", startedAt: "2026-03-16T20:00:06Z",  completedAt: "2026-03-16T20:11:55Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0009-0009-0009-ccddee112233", type: "security-findings-sync",    status: "succeeded",    subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-16T18:00:00Z", startedAt: "2026-03-16T18:00:07Z",  completedAt: "2026-03-16T18:04:58Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0010-0010-0010-ccddee112233", type: "resource-graph-discovery",  status: "succeeded",    subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-16T14:00:00Z", startedAt: "2026-03-16T14:00:04Z",  completedAt: "2026-03-16T14:11:41Z",  errorMessage: undefined },
      { id: "e3f9a1b2-0011-0011-0011-ccddee112233", type: "cost-ingestion",            status: "failed",       subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", scheduledAt: "2026-03-16T13:00:00Z", startedAt: "2026-03-16T13:00:11Z",  completedAt: "2026-03-16T13:00:38Z",  errorMessage: "BillingAccountNotFound: No billing account linked to subscription." },
      { id: "e3f9a1b2-0012-0012-0012-ccddee112233", type: "security-findings-sync",    status: "succeeded",    subscriptionId: "a1b2c3d4-0002-0002-0002-aabbccddeeff", scheduledAt: "2026-03-16T06:00:00Z", startedAt: "2026-03-16T06:00:09Z",  completedAt: "2026-03-16T06:05:03Z",  errorMessage: undefined },
    ],
  },
};

export const DEMO_REMEDIATION = {
  securityRemediations: {
    totalCount: 14,
    readyCount: 9,
    researchRequiredCount: 5,
    highPriorityCount: 5,
    items: [
      { id: "r001", findingId: "f001", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Compute/virtualMachines/demo-api-vm-01", resourceGroup: "demo-prod", resourceName: "demo-api-vm-01", resourceType: "Microsoft.Compute/virtualMachines", category: "Compute",  severity: "Critical", priority: "Critical", disposition: "ready",    title: "Enable JIT VM Access",                             summary: "Just-in-time network access not configured on production VM.",                                              rationale: "Without JIT, port 22 and 3389 remain persistently open, providing a standing attack surface.",           recommendation: "Enable JIT network access policy.", playbookSlug: "enable-jit-vm-access",          azCliSteps: ["az security jit-policy create --resource-group demo-prod --name demo-api-vm-01-jit --vm-ids /subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Compute/virtualMachines/demo-api-vm-01 --ports '[{\"number\":22,\"protocol\":\"TCP\",\"allowedSourceAddressPrefix\":\"*\",\"maxRequestAccessDuration\":\"PT3H\"}]'"], validationSteps: ["az security jit-policy show --resource-group demo-prod --name demo-api-vm-01-jit"] },
      { id: "r002", findingId: "f002", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Storage/storageAccounts/demostorprod",    resourceGroup: "demo-prod", resourceName: "demostorprod",   resourceType: "Microsoft.Storage/storageAccounts",       category: "Storage",  severity: "Critical", priority: "Critical", disposition: "ready",    title: "Disable Public Blob Access on Storage Account",    summary: "Anonymous read access enabled — any blob container can be made public by any contributor.",                 rationale: "Public blob access has caused multiple high-profile breaches. No production storage should allow anonymous access.", recommendation: "Set allowBlobPublicAccess=false.", playbookSlug: "disable-storage-public-access",  azCliSteps: ["az storage account update --name demostorprod --resource-group demo-prod --allow-blob-public-access false"], validationSteps: ["az storage account show --name demostorprod --query allowBlobPublicAccess"] },
      { id: "r003", findingId: "f003", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: "demo-prod", resourceName: null,             resourceType: "Microsoft.Network/networkSecurityGroups", category: "Network",  severity: "Critical", priority: "Critical", disposition: "research",  title: "Restrict SSH Ingress on Exposed NSG",              summary: "NSG allows 0.0.0.0/0 → TCP/22. Must identify correct management CIDR before locking down.",                rationale: "Unrestricted SSH ingress is the most common initial access vector in Azure breach incidents.",            recommendation: "Coordinate with ops to define allowed management CIDRs.", playbookSlug: "restrict-nsg-ssh",           azCliSteps: [], validationSteps: ["az network nsg rule list --nsg-name <nsg-name> --resource-group demo-prod"] },
      { id: "r004", findingId: "f004", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: "/subscriptions/a1b2c3d4-0001-0001-0001-aabbccddeeff/resourceGroups/demo-prod/providers/Microsoft.Sql/servers/demo-sqlsrv-prod",            resourceGroup: "demo-prod", resourceName: "demo-sqlsrv-prod", resourceType: "Microsoft.Sql/servers",                  category: "Data",     severity: "High",     priority: "High",     disposition: "ready",    title: "Disable SQL Server Public Network Access",         summary: "SQL Server has public endpoint enabled with no VNet service endpoint restriction.",                         rationale: "Public SQL endpoints expose the database to credential stuffing and brute-force attacks from the internet.", recommendation: "Disable public access and configure private endpoint.", playbookSlug: "disable-sql-public-access",    azCliSteps: ["az sql server update --name demo-sqlsrv-prod --resource-group demo-prod --enable-public-network false"], validationSteps: ["az sql server show --name demo-sqlsrv-prod --resource-group demo-prod --query publicNetworkAccess"] },
      { id: "r005", findingId: "f005", subscriptionId: "a1b2c3d4-0001-0001-0001-aabbccddeeff", resourceId: null,                                                                                                                                              resourceGroup: null,               resourceName: null,             resourceType: null,                                      category: "Identity", severity: "High",     priority: "High",     disposition: "research",  title: "Enforce MFA for Privileged Accounts",              summary: "One or more Global Administrator accounts lack MFA. Requires Entra ID Conditional Access configuration.",   rationale: "Compromised admin credentials without MFA provides full tenant access and are the leading cause of ransomware deployment.", recommendation: "Create Conditional Access policy requiring MFA for all admins.", playbookSlug: "enforce-mfa-admins", azCliSteps: [], validationSteps: ["az ad user list --query '[?jobTitle==`Global Administrator`]'"] },
    ],
  },
};
