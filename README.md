# Azure Inventory Graph Platform

Tenant-wide Azure inventory and cost intelligence platform with graph topology and operational UI.

## Implemented Architecture

- **API Gateway** (`apps/api`)
  - GraphQL queries: `resources`, `resource`, `graph`, `costRollup`, `tagCoverage`, `jobRuns`
  - GraphQL mutations: `runDiscovery`, `runCost`
  - REST endpoints: `/v1/jobs/discovery/run`, `/v1/jobs/cost/run`, `/v1/jobs/:id`, `/v1/exports/csv`, `/v1/exports/parquet`, `/v1/health`, `/v1/ready`
  - Redis caching for graph and cost queries
- **Discovery Scheduler** (`apps/discovery-scheduler`)
  - Enumerates subscriptions and enqueues hourly discovery jobs
- **Discovery Worker** (`apps/discovery-worker`)
  - Azure Resource Graph paged collection (`skipToken`)
  - Data-plane collectors for Storage containers, SQL DBs, Key Vault object metadata (secret metadata only)
  - Upserts PostgreSQL catalog + snapshots/tags
  - Upserts graph nodes/edges to Cosmos Gremlin (or in-memory fallback)
- **Cost Ingestion Worker** (`apps/cost-ingestion`)
  - Reads Cost Management export CSVs from Blob/ADLS path
  - Parses actual + amortized costs
  - Writes daily facts and rollups
  - Upserts `COST_FOR_DAY` graph edges and `Unattributed` nodes
- **Web UI** (`apps/web`, Next.js)
  - `/catalog`, `/resource/[id]`, `/graph`, `/cost`, `/ops/jobs`

## Data Stores

- PostgreSQL: canonical entities, snapshots, cost facts/rollups, jobs, audits, export requests
- Cosmos DB Gremlin: topology graph (`CONTAINS`, `REFERENCES`, `CONNECTED_TO`, `TAGGED_WITH`, `LOCATED_IN`, `CHILD_OF`, `COST_FOR_DAY`)
- Redis: API query caching
- Service Bus: discovery/cost queues with retry + dead-letter behavior

## Monorepo Layout

- `apps/api`
- `apps/discovery-scheduler`
- `apps/discovery-worker`
- `apps/cost-ingestion`
- `apps/web`
- `packages/contracts`
- `packages/core`
- `packages/data`
- `infra/terraform/envs/dev`
- `infra/k8s/base.yaml`

## Quick Start (Local)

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

## Quality Gates

- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Unit tests: `npm run test`
- Full build: `npm run build`

All commands currently pass in this repository.

## Infrastructure

- Terraform baseline for AKS, PostgreSQL Flexible Server, Cosmos Gremlin, Service Bus, Redis, ADLS storage, Key Vault, VNet/subnets, Log Analytics/App Insights.
- Kubernetes base manifests include API deployment, workers, and scheduler CronJob.
- CI/CD workflows:
  - `.github/workflows/ci.yml`
  - `.github/workflows/cd-nonprod.yml`
  - `.github/workflows/cd-prod.yml`

## Notes

- API authentication now validates Entra bearer tokens (JWKS signature, issuer, and audience) and maps app roles from `roles` claim and/or configured Entra groups.
- Header-based identity (`x-user-*`) is only used when `AUTH_MODE=header` or `AUTH_ALLOW_HEADER_BYPASS=true`.
- Graph store defaults to in-memory when Cosmos Gremlin config is not set, enabling local development.
- Key Vault collector intentionally catalogs metadata only and never reads secret values.
