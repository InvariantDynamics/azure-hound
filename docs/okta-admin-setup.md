# Okta Admin CLI Setup

Threat Hound treats Okta as an identity control-plane source. The local Okta CLI can inspect and administer users, groups, applications, policies, roles, authenticators, System Log events, API tokens, and related configuration, so default use must be read-only until a client-approved admin action is explicitly gated.

## Installed Mac CLI

The official beta Okta CLI is installed from source with Go:

```bash
go install github.com/okta/okta-cli-client@latest
```

Expected binary:

```bash
/go/bin/okta-cli-client
```

Verify:

```bash
okta-cli-client --help
okta-cli-client group --help
okta-cli-client user --help
okta-cli-client application --help
```

Upstream: `https://github.com/okta/okta-cli-client`

The upstream README marks the CLI as beta. Use it as an admin workstation tool and Threat Hound integration surface, not as a stable production automation dependency until the command surface stabilizes.

## Local Configuration

The CLI reads configuration from:

- `~/.okta/okta.yaml`
- `.okta.yaml` in the current project root
- environment variables

Use environment variables for local validation so secrets do not enter the repo:

```bash
export OKTA_CLIENT_ORGURL="https://example-admin.okta.com"
export OKTA_CLIENT_TOKEN="do-not-commit"
```

For local shell sessions, prefer a temporary export or a local secret manager. Do not commit `.okta.yaml`, `okta.yaml`, API tokens, private keys, or copied command output that contains secrets.

For this client org, the verified org URL is:

```text
https://example-admin.okta.com
```

The Okta CLI and `npm run okta:inventory` both support `~/.okta/okta.yaml`:

```yaml
okta:
  client:
    connectionTimeout: 30
    orgUrl: "https://example-admin.okta.com"
    token: "store-token-locally-only"
```

## First Validation Commands

Run read-oriented commands first:

```bash
okta-cli-client group lists
okta-cli-client user lists
okta-cli-client application lists
okta-cli-client systemLog lists
```

`okta-cli-client application lists` is useful as a smoke test, but the current beta command does not expose pagination flags. For a comprehensive software inventory, use the Threat Hound export script below; it uses the same `OKTA_CLIENT_*` configuration and follows Okta `Link` pagination.

## Application Inventory Export

Export all Okta applications into review-ready artifacts:

```bash
npm run okta:inventory
```

The export writes to `audit-output/okta-app-inventory-<timestamp>/`, which is ignored by Git. Core outputs:

- `applications.review.csv`: normalized application list for software/security review
- `applications.review.json`: normalized application list for downstream tooling
- `software-review-register.csv`: owner-ready review register with security, BCDR, criticality, evidence, and action fields
- `applications.raw.json`: sanitized raw application payloads
- `application-groups.raw.json`: sanitized app group assignments
- `review-backlog.md`: first-pass review wave and BCDR/security fields to complete
- `manifest.json`: export metadata without token values

Optional modes:

```bash
npm run okta:inventory -- --include-user-counts
npm run okta:inventory -- --include-users
npm run okta:inventory -- --out audit-output/client-okta-review
```

Use `--include-user-counts` when assignment volume matters for prioritization. Use `--include-users` only in an approved evidence-handling window because it writes sanitized but still identity-bearing assignment records.

Then verify Threat Hound sees the source:

```bash
npm run start --workspace @threat-hound/cli -- sources
npm run start --workspace @threat-hound/cli -- providers status
```

Start an Okta-scoped investigation case without mutation:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate start \
  --type account-compromise \
  --seed user=analyst@example.com \
  --provider okta \
  --mig standard-enterprise
```

## Guardrails

Default-safe:

- list users, groups, applications, policies, roles, authenticators, and System Log events
- use Okta evidence in investigations and tabletop response games
- review admin posture and MFA coverage

Approval-gated:

- create, update, suspend, unsuspend, deactivate, or delete users
- create, update, assign, or delete groups or applications
- change authenticators, policies, role assignments, tokens, hooks, zones, or org settings
- revoke sessions, tokens, grants, or factors

Disallowed without explicit written approval:

- using a broad super-admin API token for routine collection
- storing an API token or private key in source control
- letting an agent execute Okta mutations
- running live client tenant searches outside an approved case or validation window

## Threat Hound Integration State

Current local support:

- `okta` provider ID and provider registry definition
- `okta` evidence/tool/MIG source contracts
- Okta source readiness in CLI and web integrations
- bounded Okta MIG read tools for users, groups, applications, and System Log
- default denied `mig.okta_admin_mutation` manifest entry

Next implementation slices:

1. Add a small Okta CLI adapter that shells out only to approved read commands.
2. Normalize users, groups, applications, and System Log entries into provider resources/evidence.
3. Add posture checks for MFA coverage, privileged admin review, dormant users, and app assignment risk.
4. Add explicit action-proposal types for Okta admin operations without executing them.
5. Add tabletop inject templates for Okta identity compromise and privileged access failure.
