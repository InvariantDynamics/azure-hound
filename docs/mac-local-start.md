# Threat Hound Mac Local Start

This guide gets a Mac workstation to the current local operator surface: web UI plus CLI investigation cockpit commands.

## Current surface status

- Web UI: implemented in `apps/web`.
- CLI: implemented in `apps/cli`.
- TUI: not yet implemented as a separate terminal UI package. The current terminal cockpit is the CLI, especially `threat-hound investigate show <ticket-or-case-id> [--json]`.

## Prerequisites

- macOS with a working shell.
- Node.js `>=20`.
- npm.
- Docker Desktop or compatible Docker runtime.
- Optional: `tmux` for long-running local servers.

## Install dependencies

```bash
npm install
```

## Start local infrastructure

Start PostgreSQL and Redis:

```bash
npm run stack:up
```

The default local database URL is:

```bash
postgres://inventory:inventory@localhost:5432/inventory
```

Run migrations:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory npm run migrate
```

If migration fails with `role "inventory" does not exist`, your existing Docker volume was initialized with older credentials. Do **not** reset it if you need its data. If disposable, reset local database state with:

```bash
npm run stack:down
docker volume rm azure-hound_postgres_data
npm run stack:up
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory npm run migrate
```

## Run the web UI

For local header-auth development, run API and web together:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
AUTH_MODE=header \
API_AUTH_MODE=header \
npm run dev
```

Expected endpoints:

- API: `http://localhost:4000`
- Web: `http://localhost:5000`

If port `5000` is already occupied, run the web app on another port directly:

```bash
API_URL=http://localhost:4000 API_AUTH_MODE=header npm run dev --workspace @threat-hound/web -- -p 5001
```

Then open:

```text
http://localhost:5001/catalog
```

Source readiness is available at:

```text
http://localhost:5001/integrations
```

## Run the CLI

Build the CLI first:

```bash
npm run build --workspace @threat-hound/cli
```

Run help:

```bash
npm run start --workspace @threat-hound/cli -- --help
```

List command metadata for humans:

```bash
npm run start --workspace @threat-hound/cli -- commands
```

List command metadata for automation/TUI consumers:

```bash
npm run start --workspace @threat-hound/cli -- commands --json
```

Check status:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- status
```

Check source readiness for local product wiring:

```bash
npm run start --workspace @threat-hound/cli -- sources
npm run start --workspace @threat-hound/cli -- sources --json
```

## Run the investigation cockpit commands

Create a case:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate start \
  --type suspicious-email \
  --seed sender=evil@example.com \
  --ticket IR-1234 \
  --provider proofpoint
```

List cases for a ticket:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate list --ticket IR-1234
```

Show the case cockpit in text mode:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate show IR-1234
```

Show the same case cockpit in JSON mode:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate show IR-1234 --json
```

Current `investigate show` output includes:

- case details
- seeds
- evidence items
- evidence entity pivots
- tool invocations
- approval-gated action proposals

## Long-running server workflow with tmux

Start web only in a tmux session:

```bash
tmux new-session -d -s threat-hound-web \
  'API_URL=http://localhost:4000 API_AUTH_MODE=header npm run dev --workspace @threat-hound/web'
```

Attach to the session:

```bash
tmux attach -t threat-hound-web
```

Stop it from inside tmux with `Ctrl-C`, then detach or exit.

## Validation commands

```bash
npm test --workspace @threat-hound/cli
npm run typecheck --workspace @threat-hound/cli
npm run build --workspace @threat-hound/cli
npm test --workspace @threat-hound/data -- evidence.test.ts
npm run typecheck --workspace @threat-hound/data
npm run build --workspace @threat-hound/data
```
