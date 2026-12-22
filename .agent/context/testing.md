# Testing

Prefer targeted package tests first, then expand validation to the full repo when a change crosses package boundaries.

Use package tests for changed areas:

- contracts/events/types: `npm test --workspace @threat-hound/contracts`
- provider logic and reports: `npm test --workspace @threat-hound/core`
- migrations/repositories: `npm test --workspace @threat-hound/data`
- CLI commands: `npm test --workspace @threat-hound/cli`
- MCP/tool gateway/agents: `npm test --workspace @threat-hound/agent-core`

Full handoff gate:

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

Classify validation evidence as one of:

- local mocked: no live client system touched
- local integration: local PostgreSQL/Redis/Docker only
- live read-only: scoped provider token or client system read only
- live mutating: requires explicit human approval and rollback notes
