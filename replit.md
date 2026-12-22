# Threat Hound — Invariant Dynamics

Provider-aware security posture, SRE health, risk assessment, and report export platform with Azure as the baseline provider.

## Architecture

This is an npm workspaces monorepo. The main apps are:

| App | Description | Port |
|-----|-------------|------|
| `apps/web` | Next.js 15 frontend | 5000 |
| `apps/api` | Fastify + GraphQL API | 4000 |
| `apps/discovery-worker` | Azure Resource Graph collector | — |
| `apps/discovery-scheduler` | Hourly discovery job enqueuer | — |
| `apps/cost-ingestion` | Azure Cost Management CSV ingestion | — |

Shared packages: `packages/contracts`, `packages/core`, `packages/data`

## UI Pages

| Route | Description | Requires API |
|-------|-------------|--------------|
| `/catalog` | Resource inventory explorer with filters + CSV/MD export | Yes |
| `/security` | Defender for Cloud findings, secure score, exposure metrics | Yes |
| `/security/remediation` | Prioritized remediation queue with CLI playbooks | Yes |
| `/sre` | SRE posture scores, monitor asset inventory, recommendations | Yes |
| `/runs` | Discovery job run history and health | Yes |
| `/risk` | **Critical Risk Assessment - Azure environment** (always available) | No |
| `/reports` | Report export hub — all CSV + MD exports | Partial |
| `/resource/[id]` | Resource detail view | Yes |

## Report Exports (API Routes)

All exports accessible from `/reports` or directly:

| Endpoint | Formats | Requires API |
|----------|---------|--------------|
| `/api/reports/risk` | CSV, MD | No (static) |
| `/api/reports/security` | CSV, MD | Yes |
| `/api/reports/remediation` | CSV, MD | Yes |
| `/api/reports/inventory` | CSV, MD | Yes |
| `/api/reports/sre` | CSV, MD | Yes |

## Design System

Dark enterprise theme using CSS custom properties. Key classes:
- `.card`, `.card-critical`, `.card-high`, `.card-brand`, `.card-success` — card variants
- `.metric`, `.metric-critical`, `.metric-low`, `.metric-brand` — KPI numbers
- `.severity-critical/high/medium/low/informational` — badge pills
- `.score-bar-track` + `.score-bar-fill` + `.score-bar-brand/low/high` — progress bars
- `.grid.two/three/four/five` — responsive grid layouts
- `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-sm` — buttons
- `.page-header-row`, `.page-title`, `.page-subtitle` — page headings
- `.table-wrap` — responsive table container
- `.filter-bar` — filter input row
- `.alert-critical/warning/info` — alert banners

## Running on Replit

The configured workflow starts the Next.js frontend (no backend required):
```
npm run dev --workspace @threat-hound/web
```
Serves on port 5000 (required for Replit webview). The `/risk` and `/reports` pages work without any backend.

## Full Stack (requires secrets)

```
npm run dev
```
Starts API (port 4000) + web (port 5000) concurrently.

## Required Secrets for API Backend

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis URL (default: `redis://localhost:6379`) |
| `AUTH_MODE` | `header` (dev bypass) or `entra` (Azure AD) |
| `AZURE_TENANT_ID` / `ENTRA_TENANT_ID` | Required when `AUTH_MODE=entra` |
| `ENTRA_API_AUDIENCES` | Comma-separated API audiences |
| `SERVICE_BUS_CONNECTION_STRING` | Azure Service Bus |
| `API_URL` | API URL for web app (default: `http://localhost:4000`) |
