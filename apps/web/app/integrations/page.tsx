type Integration = {
  id: string;
  name: string;
  role: string;
  status: "ready" | "missing-config" | "planned";
  requiredEnv: string[];
  configuredEnv: string[];
  nextStep: string;
};

export const dynamic = "force-dynamic";

function configuredEnv(names: readonly string[]): string[] {
  return names.filter((name) => typeof process.env[name] === "string" && process.env[name]!.trim().length > 0);
}

function integrationStatus(requiredEnv: string[]): Pick<Integration, "status" | "configuredEnv"> {
  const configured = configuredEnv(requiredEnv);
  return {
    status: configured.length === requiredEnv.length ? "ready" : "missing-config",
    configuredEnv: configured,
  };
}

function getIntegrations(): Integration[] {
  const database = integrationStatus(["DATABASE_URL"]);
  const cloudflare = integrationStatus(["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  const okta = integrationStatus(["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_TOKEN"]);
  const fly = integrationStatus(["FLY_API_TOKEN", "FLY_ORG"]);
  const synadia = integrationStatus(["SYNADIA_TOKEN", "NATS_URL"]);

  return [
    {
      id: "database",
      name: "PostgreSQL",
      role: "Canonical persistence for inventory, cases, evidence, portals, and reports.",
      requiredEnv: ["DATABASE_URL"],
      nextStep: "Set DATABASE_URL and run migrations before starting API-backed views.",
      ...database,
    },
    {
      id: "cloudflare",
      name: "Cloudflare",
      role: "Live source for DNS, WAF, Gateway, Access posture, and security events.",
      requiredEnv: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
      nextStep: "Create a scoped API token for read-only posture and event access.",
      ...cloudflare,
    },
    {
      id: "okta",
      name: "Okta",
      role: "Identity admin source for users, groups, applications, roles, policies, and System Log review.",
      requiredEnv: ["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_TOKEN"],
      nextStep: "Install okta-cli-client, set a least-privilege token, and validate read-only commands before any admin action.",
      ...okta,
    },
    {
      id: "fly",
      name: "Fly.io",
      role: "Compute target for API, workers, and future product cockpit services.",
      requiredEnv: ["FLY_API_TOKEN", "FLY_ORG"],
      nextStep: "Create a deploy token and define app names before remote deployment.",
      ...fly,
    },
    {
      id: "synadia",
      name: "Synadia / NATS",
      role: "Event backbone for source events, worker coordination, replay, and audit streams.",
      requiredEnv: ["SYNADIA_TOKEN", "NATS_URL"],
      nextStep: "Create Synadia credentials and then wire NATS clients and stream subjects.",
      ...synadia,
    },
  ];
}

function statusClass(status: Integration["status"]): string {
  if (status === "ready") return "severity-low";
  if (status === "planned") return "severity-informational";
  return "severity-medium";
}

export default function IntegrationsPage() {
  const integrations = getIntegrations();
  const readyCount = integrations.filter((integration) => integration.status === "ready").length;

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Source Integrations</h1>
          <p className="page-subtitle">
            {readyCount} of {integrations.length} connection surfaces have local configuration.
          </p>
        </div>
      </div>

      <div className="card card-brand">
        <h2>Product Backbone Readiness</h2>
        <p>
          This page is intentionally read-only. It shows whether local process configuration is present for the systems that will turn Threat Hound into a live product: Cloudflare and Okta for security sources, Fly.io for compute, Synadia/NATS for eventing, and PostgreSQL for durable state.
        </p>
      </div>

      <div className="grid two">
        {integrations.map((integration) => {
          const missingEnv = integration.requiredEnv.filter((name) => !integration.configuredEnv.includes(name));
          return (
            <div key={integration.id} className="card">
              <div className="page-header-row" style={{ marginBottom: 12 }}>
                <div>
                  <h2>{integration.name}</h2>
                  <p>{integration.role}</p>
                </div>
                <span className={`severity ${statusClass(integration.status)}`}>{integration.status}</span>
              </div>

              <div className="grid" style={{ gap: 10 }}>
                <div>
                  <h3>Required Environment</h3>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {integration.requiredEnv.map((name) => (
                      <span key={name} className="tag">{name}</span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3>Configured</h3>
                  {integration.configuredEnv.length > 0 ? (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {integration.configuredEnv.map((name) => (
                        <span key={name} className="tag">{name}</span>
                      ))}
                    </div>
                  ) : (
                    <p>No required environment variables detected.</p>
                  )}
                </div>

                {missingEnv.length > 0 && (
                  <div>
                    <h3>Missing</h3>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {missingEnv.map((name) => (
                        <span key={name} className="severity severity-medium">{name}</span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h3>Next Step</h3>
                  <p>{integration.nextStep}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
