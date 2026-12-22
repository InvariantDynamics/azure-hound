# Auth And PIM

Agents must not activate PIM, read secrets, or execute destructive actions without explicit approval gates.

Auth modes:

- Production-oriented API auth uses Entra bearer-token verification.
- Header auth is for local bootstrap only through `AUTH_MODE=header` or `AUTH_ALLOW_HEADER_BYPASS=true`.
- Non-local deployments should not enable header bypass unless a documented compensating control exists.

Secret handling:

- Store credential references as `secretRef`, not secret values.
- Do not commit `.env`, provider tokens, Okta API tokens/private keys, deploy tokens, or Synadia/NATS credentials.
- Key Vault collection is metadata-only; never read secret values.

PIM and approval:

- PIM activation is a human operation.
- Tool gateway checks `requiredPimRoles` against already-active roles and blocks when missing.
- Destructive or approval-required tools must have `approved=true` on the invocation request and a recorded approval path.
