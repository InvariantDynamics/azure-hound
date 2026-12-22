import type { ProviderDefinition } from "@threat-hound/contracts";

export const oktaProviderDefinition: ProviderDefinition = {
  id: "okta",
  displayName: "Okta",
  domains: ["okta.com", "okta-emea.com", "oktapreview.com"],
  authProfiles: [
    {
      id: "api-token",
      displayName: "API Token",
      description: "Okta API token for local admin CLI bootstrap. Token inherits the creating administrator privileges.",
      metadata: { kind: "api-token", cliEnv: ["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_TOKEN"] },
    },
    {
      id: "oauth-private-key",
      displayName: "OAuth Private Key",
      description: "OAuth 2.0 service app with private key and explicit management API scopes.",
      metadata: {
        kind: "oauth-private-key",
        cliEnv: ["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_AUTHORIZATIONMODE", "OKTA_CLIENT_CLIENTID"],
      },
    },
  ],
  collectors: [
    {
      id: "users",
      displayName: "Users",
      resourceTypes: ["okta/user"],
      description: "Collect Okta user inventory and lifecycle status.",
      metadata: { scope: "identity" },
    },
    {
      id: "groups",
      displayName: "Groups",
      resourceTypes: ["okta/group"],
      description: "Collect Okta groups and membership posture.",
      metadata: { scope: "identity" },
    },
    {
      id: "applications",
      displayName: "Applications",
      resourceTypes: ["okta/application"],
      description: "Collect Okta application assignments and sign-on posture.",
      metadata: { scope: "application" },
    },
    {
      id: "system-log",
      displayName: "System Log",
      resourceTypes: ["okta/system-log-event"],
      description: "Collect Okta System Log evidence for investigation and tabletop response games.",
      metadata: { scope: "event" },
    },
  ],
  postureChecks: [
    {
      id: "mfa-coverage",
      displayName: "MFA Coverage",
      description: "Review authenticator and policy coverage for privileged and workforce users.",
      severity: "High",
      metadata: { category: "identity-access" },
    },
    {
      id: "admin-role-review",
      displayName: "Admin Role Review",
      description: "Review administrators, role assignments, and privileged access governance.",
      severity: "High",
      metadata: { category: "privileged-operations" },
    },
    {
      id: "inactive-users",
      displayName: "Inactive User Review",
      description: "Identify dormant or stale user accounts and group assignments.",
      severity: "Medium",
      metadata: { category: "identity-hygiene" },
    },
  ],
  portalKeys: ["okta.admin"],
  supportsInventory: true,
  supportsEvents: true,
  supportsRemediation: false,
};
