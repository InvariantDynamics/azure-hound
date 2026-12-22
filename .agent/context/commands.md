# Commands

Canonical repo gates:

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

Local infrastructure:

```bash
npm run stack:up
npm run migrate
npm run stack:down
```

Local API and web:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory AUTH_MODE=header API_AUTH_MODE=header npm run dev
```

CLI:

```bash
npm run build --workspace @threat-hound/cli
npm run start --workspace @threat-hound/cli -- --help
npm run start --workspace @threat-hound/cli -- commands
npm run start --workspace @threat-hound/cli -- sources
```

Targeted tests:

```bash
npm test --workspace @threat-hound/contracts
npm test --workspace @threat-hound/core
npm test --workspace @threat-hound/data
npm test --workspace @threat-hound/agent-core
npm test --workspace @threat-hound/cli
```
