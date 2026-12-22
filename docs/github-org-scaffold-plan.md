# GitHub Org Scaffold Plan

This repository now contains the local factory needed to scaffold the GitHub repository structure for the existing `example-azure-iac` organization.

## Scope

- Shared platform and governance repos required to operate the org
- Per-resource-group Azure IaC repos generated from the OpenTofu export bundle
- Local manifests and repo seed content only

This implementation does not create remote GitHub repositories directly. It generates deterministic seed directories and manifests that can be used to create and populate those repositories.

## Shared Platform Repo Set

- `.github`
- `platform-workflows`
- `platform-policies`
- `platform-bootstrap`
- `platform-observability`
- `platform-runbooks`
- `rg-template`
- `migration-tracker`

## Resource-Group Repo Model

- Source of truth: `audit-output/opentofu-export-*/resource-groups.json`
- Naming convention: `rg-<normalized-resource-group-name>`
- Repo modes:
  - `runnable`
  - `partial-review-required`
  - `disabled-failed-export`
- Migration waves:
  - `wave-1`
  - `wave-2`
  - `wave-3`
  - `disabled`

The generator creates:

- `platform-repos.json`
- `resource-group-repos.json`
- `all-repos.json`
- `custom-properties.json`
- `platform-repos/` seed directories
- `resource-group-repos/` seed directories

## Seed Content Rules

Runnable RG repos receive:

- `tofu/`
- `README.md`
- `playbook.md`
- `export-manifest.json`
- `import.sh`
- `import-commands.txt`
- `resource-ids.txt`
- `CODEOWNERS`
- reusable-workflow callers under `.github/workflows/`
- `tofu/backend.tf`

Partial RG repos omit `apply.yml` and receive `APPLY_DISABLED.md`.

Failed RG repos are scaffolded as blocked placeholders and do not receive runnable workflows.

Excluded by default:

- `inventory.json`
- `aztfexport.stdout.log`
- `aztfexport.stderr.log`

## Usage

Generate scaffold output from the latest export bundle:

```bash
npm run github:scaffold
```

Generate scaffold output from a specific bundle and output path:

```bash
npm run github:scaffold -- \
  --bundle audit-output/opentofu-export-2026-03-18T21-40-29.373Z \
  --output audit-output/github-org-scaffold-manual \
  --org example-azure-iac
```

The generated output is written under `audit-output/`, which is already ignored by Git.

## Operational Defaults

- GitHub-hosted runners
- Azure OIDC login for workflow execution
- Dedicated policy/workflow/bootstrap repos instead of overloading `.github`
- Lean RG repo content instead of committing full export bundles
- Failed bundles remain represented as disabled repos for parity and tracking
