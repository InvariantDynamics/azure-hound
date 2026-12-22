# Contributing

## Development setup

```bash
npm install
docker compose up -d
cp .env.example .env
npm run migrate
npm run dev          # API + web UI
npm run dev:workers  # workers in a second terminal
```

See `docs/mac-local-start.md` for a Mac-focused walkthrough.

## Quality gates

Every pull request should pass:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Ground rules

- Never commit secrets, `.env` files, real tenant or subscription identifiers,
  customer resource names, or raw audit output. Use synthetic data in demo
  and test fixtures.
- Keep collection read-only unless a change is explicitly about an
  approval-gated action.
- Add or update tests for behavior changes.
- Keep provider-specific behavior behind the provider contracts.
- Describe the security impact of a change in the pull request.

## License

By contributing, you agree that your contributions are licensed under the
terms of this repository: MIT with the additional No-Claude restriction in
[LICENSE](LICENSE).
