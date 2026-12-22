# Threat Hound

Provider-aware security, remediation, SRE posture, and run visibility platform with Azure as the baseline provider.

## Implemented Architecture

- **API Gateway** (`apps/api`)
  - GraphQL queries: `resources`, `resourceGroups`, `resource`, `costRollup`, `securityOverview`, `securityFindings`, `securityRemediations`, `tagCoverage`, `jobRuns`
  - GraphQL mutations: `runDiscovery`, `runCost`
  - REST endpoints: `/v1/jobs/discovery/run`, `/v1/jobs/cost/run`, `/v1/jobs/:id`, `/v1/exports/csv`, `/v1/exports/parquet`, `/v1/health`, `/v1/ready`
  - Redis caching for inventory, security, and cost queries
- **Discovery Scheduler** (`apps/discovery-scheduler`)
  - Enumerates subscriptions and enqueues hourly discovery jobs
- **Discovery Worker** (`apps/discovery-worker`)
  - Azure Resource Graph paged collection (`skipToken`)
  - Data-plane collectors for Storage containers, SQL DBs, Key Vault object metadata (secret metadata only)
  - Upserts PostgreSQL catalog + snapshots/tags
- **Cost Ingestion Worker** (`apps/cost-ingestion`)
  - Reads Cost Management export CSVs from Blob/ADLS path
  - Parses actual + amortized costs
  - Writes daily facts and rollups
- **Web UI** (`apps/web`, Next.js)
  - `/catalog`, `/resource/[id]`, `/security`, `/sre`, `/security/remediation`, `/runs`

## Data Stores

- PostgreSQL: canonical entities, snapshots, cost facts/rollups, jobs, audits, export requests
- Redis: API query caching
- Service Bus: discovery/cost queues with retry + dead-letter behavior

## Monorepo Layout

- `apps/api`
- `apps/discovery-scheduler`
- `apps/discovery-worker`
- `apps/cost-ingestion`
- `apps/cli`
- `apps/investigation-orchestrator`
- `apps/web`
- `apps/ado-code-reviewer`
- `packages/agent-core`
- `packages/contracts`
- `packages/core`
- `packages/data`
- `packages/mig-client`
- `infra/terraform/envs/dev`
- `infra/k8s/base.yaml`

## Quick Start (Local)

For a Mac-focused UI + CLI operator walkthrough, see [`docs/mac-local-start.md`](docs/mac-local-start.md).
For the security ops and engineering operating model, see [`docs/security-team-operating-model.md`](docs/security-team-operating-model.md).
For BCDR, tabletop, response gaming, and software capability review, see [`docs/bcdr-tabletop-and-software-review-program.md`](docs/bcdr-tabletop-and-software-review-program.md).
For local Okta admin CLI setup and guardrails, see [`docs/okta-admin-setup.md`](docs/okta-admin-setup.md).
For production connection boundaries across Cloudflare, Fly.io, and Synadia/NATS, see [`docs/product-connection-plan.md`](docs/product-connection-plan.md).

1. Install dependencies:

```bash
npm install
```

2. Start local infra:

```bash
docker compose up -d
```

3. Configure env:

```bash
cp .env.example .env
# Default auth mode is Entra (`AUTH_MODE=entra`).
# For local bootstrap without Entra token flow, set:
# AUTH_MODE=header
# API_AUTH_MODE=header
```

4. Run DB migration:

```bash
npm run migrate
```

5. Start API + UI:

```bash
npm run dev
```

6. Start workers (separate terminal):

```bash
npm run dev:workers
```

7. Trigger scheduler manually (optional):

```bash
npm run dev:scheduler
```

8. Run a direct local inventory audit against the subscriptions visible to your `az` session:

```bash
npm run stack:up
npm run audit:local
```

9. Export the latest remediation queue and per-item Markdown playbooks:

```bash
npm run remediation:export
```

10. Export Okta application inventory for software and security review:

```bash
npm run okta:inventory
```

11. Generate per-resource-group OpenTofu export bundles for the current Azure CLI subscription:

```bash
npm run tofu:export
```

12. Generate GitHub organization scaffold bundles from the latest OpenTofu export:

```bash
npm run github:scaffold
```

13. Equivalent `make` harness:

```bash
make stack-up
make audit
make remediation-export
make tofu-export
make serve-local
```

## Quality Gates

- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Unit tests: `npm run test`
- Full build: `npm run build`
- Local org inventory audit: `npm run audit:local`
- Okta application inventory export: `npm run okta:inventory`
- Remediation export bundle: `npm run remediation:export`
- Stable local UI/API run: `npm run serve:local`

All commands currently pass in this repository.

## Infrastructure

- Terraform baseline for AKS, PostgreSQL Flexible Server, Service Bus, Redis, ADLS storage, Key Vault, VNet/subnets, Log Analytics/App Insights.
- Kubernetes base manifests include API deployment, workers, and scheduler CronJob.
- CI/CD workflows:
  - `.github/workflows/ci.yml`
  - `.github/workflows/cd-nonprod.yml`
  - `.github/workflows/cd-prod.yml`

## Notes

- API authentication now validates Entra bearer tokens (JWKS signature, issuer, and audience) and maps app roles from `roles` claim and/or configured Entra groups.
- Header-based identity (`x-user-*`) is only used when `AUTH_MODE=header` or `AUTH_ALLOW_HEADER_BYPASS=true`.
- Key Vault collector intentionally catalogs metadata only and never reads secret values.
- Local remediation exports are written to `audit-output/security-remediation-<timestamp>/` with `remediation-list.csv`, `remediation-list.json`, and one Markdown playbook per remediation item.
- Local OpenTofu exports are written to `audit-output/opentofu-export-<timestamp>/` with one directory per resource group, generated HCL under `tofu/`, import commands, and per-resource-group runbooks/playbooks.
- `npm run tofu:export` requires `aztfexport`, `terraform`, and `tofu` in addition to a working Azure CLI session. `aztfexport` shells out to `terraform` during export generation, while the generated import workflow uses `tofu`.
- For stable local use, prefer `make serve-local` over mixing `next dev` with concurrent builds. The production-style run path serves CSS/assets correctly and avoids `.next/` corruption during rebuilds.
- Topology is intentionally out of scope for this toolset. The active product surface is inventory, security, remediation, SRE posture, and inventory-run visibility.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, quality gates, and ground rules. Community expectations are covered by the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately per [SECURITY.md](SECURITY.md).

## License

MIT with an additional No-Claude use restriction; see [LICENSE](LICENSE). This is a source-available license, not an OSI-approved open-source license.

