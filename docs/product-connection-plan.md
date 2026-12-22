# Product Connection Plan

This document defines the first production-oriented connection boundary for Threat Hound. It prepares the repo to connect to real systems without putting secrets, one-off account state, or imperative setup into source control.

## Target Roles

| System | Role | First Use |
| --- | --- | --- |
| Cloudflare | Security source and edge surface | DNS, WAF, Gateway, Access posture and event search |
| Okta | Identity admin and audit source | Users, groups, applications, roles, policies, and System Log review |
| Fly.io | Compute/runtime platform | API, workers, and future cockpit services |
| Synadia / NATS | Event backbone | Source event ingestion, worker coordination, replay, audit streams |
| PostgreSQL | Durable system of record | Inventory, cases, evidence, portals, action proposals |

## Current Repo State

- Cloudflare provider code exists for posture and event search.
- Okta is registered as an identity provider/source with local CLI setup docs and guarded MIG read tools.
- CLI source readiness exists through `threat-hound sources [--json]`.
- Web source readiness exists at `/integrations`.
- Investigation CLI cockpit can show cases, seeds, evidence, entities, tool invocations, and action proposals.
- No Fly.io deployment manifests are committed yet.
- NATS/Synadia event subjects and typed envelopes are defined in `packages/contracts/src/events.ts`.
- No NATS/Synadia client is wired yet.
- No external account mutation should happen from local scripts until deployment and credential boundaries are explicit.

## Environment Contract

These are names only. Never commit values.

```bash
DATABASE_URL=
CLOUDFLARE_API_TOKEN=
CLOUDFLARE_ACCOUNT_ID=
OKTA_CLIENT_ORGURL=
OKTA_CLIENT_TOKEN=
FLY_API_TOKEN=
FLY_ORG=
SYNADIA_TOKEN=
NATS_URL=
```

## Cloudflare Connection Boundary

Required first token scope should be read-only and constrained to the account/zone surfaces needed by the provider:

- account read
- zone read
- DNS read
- Zero Trust / Gateway read, if using Gateway event search
- WAF/security event read, if using WAF event search

Do not use an all-powerful API token for normal operation.

First validation path:

```bash
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
npm run start --workspace @threat-hound/cli -- sources
```

Then use existing external-api commands only when the token is scoped correctly:

```bash
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
npm run start --workspace @threat-hound/cli -- cloudflare gateway search --limit 10
```

## Okta Connection Boundary

Okta should be treated as an identity control plane. Read access is useful for software capability review, identity compromise tabletop exercises, and incident response games. Admin mutations are high impact and must stay approval-gated.

Local CLI bootstrap uses:

```bash
OKTA_CLIENT_ORGURL=https://your-org.okta.com
OKTA_CLIENT_TOKEN=...
```

First validation path:

```bash
okta-cli-client group lists
okta-cli-client user lists
npm run start --workspace @threat-hound/cli -- sources
```

Do not use a broad super-admin token for routine operation. Prefer OAuth service-app credentials with explicit scopes for durable automation once the adapter is built.

## Fly.io Connection Boundary

Fly.io should initially host stateless services only:

- API service
- worker process
- future cockpit/web service if we choose not to host web on Cloudflare Pages

Do not deploy from this repo until these are explicit:

- app names
- organization
- region
- secret names
- release rollback command
- database/network path

Expected first artifact:

- `fly.api.toml` or `infra/fly/api.toml`
- `fly.worker.toml` or `infra/fly/worker.toml`
- deployment runbook with `fly secrets set`, not secret values

## Synadia / NATS Connection Boundary

NATS should become the event/control backbone, not an ad hoc side channel.

Initial subject plan:

```text
threat_hound.sources.cloudflare.events
threat_hound.sources.azure.events
threat_hound.investigations.case.created
threat_hound.investigations.evidence.created
threat_hound.actions.proposed
threat_hound.actions.decided
threat_hound.audit.tool_invocations
```

Initial stream plan:

- `THREAT_HOUND_SOURCES` for source events
- `THREAT_HOUND_INVESTIGATIONS` for case/evidence/action events
- `THREAT_HOUND_AUDIT` for tool invocation and operator events

First implementation should add a small NATS package or module with:

- typed event envelopes
- bounded reconnect behavior
- explicit subject constants
- no automatic vendor calls
- tests using mocks, not live Synadia

The first event-contract layer now exists without live account mutation. It defines:

- `EVENT_SUBJECTS`
- `ThreatHoundEventEnvelope`
- `ThreatHoundEvent`
- source, investigation, action, and tool-invocation audit payload types

## Recommended Next Slices

1. Add a NATS publisher abstraction with mock tests.
2. Emit local events from investigation case/evidence/action creation paths.
3. Add Fly.io deployment manifests for API and workers, without pushing secrets.
4. Add Cloudflare connector validation commands that make minimal read-only API calls.
