# Threat Hound Security Team Operating Model

Threat Hound is the embedded security operations and engineering arena for a client security team. It is meant to sit close to real client systems while keeping a hard boundary between observation, analysis, approval, and mutation.

## Operating Intent

Use Threat Hound as a forward-deployed cyber DoD space:

- security operators can inspect provider posture, source readiness, investigations, evidence, and proposed actions
- engineering can test provider integrations, agent workflows, and deployment paths against controlled local or embedded environments
- BCDR and incident leaders can rehearse major cyber decisions, recovery constraints, and communications with evidence captured in the same arena
- client application owners can move through a structured security and capability review for the software they operate
- agents can assist with context gathering, report drafting, and action proposals without receiving default access to secrets, PIM activation, mailbox bodies, or remediation execution

The product should be treated as an embedded testing arena first and a production control plane only after deployment, credential, and approval gates are explicit.

## Current Team Surfaces

| Surface | Primary users | Purpose | Safety posture |
| --- | --- | --- | --- |
| Web UI | analysts, engineering leads | Inventory, security, SRE, reports, integrations | Read-oriented local cockpit |
| CLI | operators, engineers, agents | Status, provider registry, source readiness, reports, investigations, MIG | Mixed read/local-write with command metadata |
| Provider core | platform/security engineering | Azure baseline, Cloudflare inventory/posture/events | Tests use mocks for external APIs |
| Data layer | engineering | Provider accounts/resources/findings, cases, evidence, actions, portals | PostgreSQL system of record |
| Agent core | embedded agents, reviewers | Context packs, MCP tools, tool gateway, review engine, investigation agents | Safe MCP tools by default |
| MIG client | advanced investigations | Case-scoped tool manifest and exposure controls | Profile-bound, case-scoped, approval-aware |

Program tracks:

- security operations and provider posture
- BCDR readiness and major cyber tabletop exercises
- technical response games using cases, evidence, MIG, and action proposals
- comprehensive software security and capability review

## Security Boundaries

Default-safe:

- provider registry inspection
- CLI command discovery
- local report generation
- local case creation and case review
- evidence summarization and report drafting
- mocked Cloudflare/provider tests
- MCP tools listed in the default allowlist

Approval-gated:

- MIG instance start for a case
- action approval or rejection
- any tool requiring active PIM roles
- any destructive or remediation-class tool
- any live external API query against client telemetry

Disallowed by default:

- storing plaintext secrets
- reading raw secrets from Key Vault or provider secret stores
- activating PIM from an agent path
- executing remediation directly from analysis output
- using broad provider tokens when a scoped read-only token is enough
- executing Okta admin mutations from agent or tabletop paths
- wiring live mail/body search without an explicit data egress policy

## Operator Loop

1. Check local readiness.

```bash
npm run start --workspace @threat-hound/cli -- status
npm run start --workspace @threat-hound/cli -- sources
npm run start --workspace @threat-hound/cli -- commands
```

2. Start a case from a ticket, alert, email, URL, account, endpoint, or provider signal.

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate start \
  --type suspicious-email \
  --seed sender=example@contoso.test \
  --ticket IR-1234 \
  --provider proofpoint
```

3. Review the case cockpit before expanding scope.

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate show IR-1234
```

4. Use MIG only when a case needs controlled tool access and the profile matches the data sensitivity.

```bash
npm run start --workspace @threat-hound/cli -- mig profiles list
npm run start --workspace @threat-hound/cli -- mig start --case case-123 --profile standard-enterprise
npm run start --workspace @threat-hound/cli -- mig tools --case case-123
```

5. Convert findings into action proposals. Execute nothing until approval, role, and PIM requirements are satisfied.

## Engineering Loop

1. Keep changes small and buildable.
2. Run targeted package tests first.
3. Expand to repo-level gates before handoff.
4. Use mock provider tests unless the task is explicitly live-connection validation.
5. Record whether validation was local, mocked, or live.

Canonical gates:

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

For provider or investigation work, also run the closest package tests:

```bash
npm test --workspace @threat-hound/contracts
npm test --workspace @threat-hound/core
npm test --workspace @threat-hound/data
npm test --workspace @threat-hound/agent-core
npm test --workspace @threat-hound/cli
```

## Embedded Deployment Readiness

Before a client-team embedded deployment, require:

- named deployment owner and incident contact
- target runtime decision for API, web, workers, and event backbone
- PostgreSQL backup and restore path
- secret names and rotation process, not secret values in source
- Cloudflare token scope review
- Entra auth configuration and header-auth disablement for non-local environments
- NATS/Synadia stream and subject ownership
- rollback command for each deployed service
- smoke test that proves web, API, CLI, database, and source readiness work together

## Agent Use Policy

Agents may:

- inspect repository context
- run local tests and builds
- draft reports and recommendations
- propose action plans
- generate case summaries from already-approved evidence

Agents must not:

- request or persist secrets
- activate PIM
- perform live telemetry searches without approval
- execute remediation
- bypass human approval on action proposals

The default MCP policy allows only repo/context/schema/test/portal lookups. Extend it per environment only after documenting the reason, owner, and rollback.

## Immediate Next Slices

1. Add a NATS publisher abstraction behind the existing event contracts, with mock tests only.
2. Add software review register contracts and report output for the capability taxonomy.
3. Add tabletop scenario/case templates for BCDR and major cyber exercises.
4. Emit local events from case, evidence, action, and tool-invocation repository paths.
5. Add embedded deployment manifests and runbooks without committing secrets.
6. Add a read-only Cloudflare connector validation command that reports scopes and account visibility.
7. Promote the current CLI investigation cockpit into the first analyst-facing web investigation view.
