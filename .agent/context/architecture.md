# Architecture

Threat Hound is a provider-aware security operations and engineering arena. Azure remains the baseline provider, with Cloudflare inventory, posture, and event-search modules implemented as the first additional provider.

Primary surfaces:

- `apps/web`: Next.js analyst cockpit for inventory, security, SRE, reports, and integrations.
- `apps/api`: Fastify API with GraphQL, REST job/report routes, Redis caching, and Entra/header auth modes.
- `apps/cli`: operator CLI for status, command metadata, providers, sources, portals, reports, investigations, MIG, and Cloudflare commands.
- `apps/discovery-worker` and `apps/discovery-scheduler`: Azure and Cloudflare discovery execution.
- `apps/investigation-orchestrator`: case/task planning for investigation swarms.
- `packages/contracts`: shared provider, investigation, MIG, action, evidence, and event contracts.
- `packages/core`: provider registry, Azure helpers, Cloudflare client/collectors/posture/events/reports, remediation/SRE/report logic.
- `packages/data`: PostgreSQL migrations and repositories for inventory, providers, portal registry, cases, evidence, actions, and audit.
- `packages/agent-core`: context packs, MCP server/tools, tool gateway, review engine, prompts, config generation, and investigation agents.
- `packages/mig-client`: case-scoped Model Interface Gateway profiles, manifests, and tool-call policy checks.

Safety model:

- Default MCP tools are read-only context/schema/test/portal lookups.
- Tool gateway blocks missing roles, inactive PIM, missing approvals, rate-limit excess, and exhausted query budget.
- Provider credentials are represented by `secretRef`; plaintext credential fields are rejected in repository code.
- Local tests use mocks for live provider APIs unless a task explicitly asks for live validation.
- Okta is an identity admin provider/source. Treat Okta mutations as approval-gated even when the local CLI can perform them.

Program expansion:

- BCDR readiness maps critical business services to software, providers, identities, vendors, recovery objectives, backups, and workarounds.
- Tabletop exercises use Threat Hound cases and evidence to capture decisions, gaps, and action proposals.
- Response games use synthetic or approved evidence, MIG profiles, and tool gateway controls to rehearse technical workflows.
- Software capability review should capture system ownership, criticality, data class, identity, logging, backup, vendor, integration, and recovery evidence.
