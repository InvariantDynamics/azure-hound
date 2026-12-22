# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report privately through GitHub's "Report a vulnerability" feature
(Security tab -> Advisories) on this repository, or contact the maintainers
through the Invariant Dynamics organization on GitHub
(https://github.com/InvariantDynamics).

Include the affected component, impact, reproduction steps, and any evidence
as a sanitized reference. Do not send secrets, credentials, production
exports, or real customer data.

## Scope

This project collects and displays cloud posture data and can propose
remediation actions. It is designed for read-only collection by default;
mutating actions require explicit approval. Issues of interest include:

- credential or secret exposure in code, configuration, logs, or exports
- authentication or authorization bypass in the API or web UI
- unsafe default behavior in discovery, remediation, or export paths
- injection or path traversal in data ingestion
- accidental collection or retention of secret values

## Handling

Reports are triaged by the maintainers. Confirmed issues are fixed, tested,
and disclosed in the repository's security advisories with credit to the
reporter where desired.
