# BCDR, Cyber Tabletop, and Software Capability Review Program

This program extends Azure Hound and Threat Hound from security posture tooling into a client security preparedness arena. The goal is to help the client organization understand its software estate, critical dependencies, recoverability, cyber response readiness, and operational decision paths before a real incident.

## Program Outcomes

Deliver these outcomes for the client security team:

- critical software and service inventory with business owners, technical owners, dependencies, and recovery expectations
- security capability review of each major software platform, SaaS service, cloud workload, and integration
- BCDR readiness profile for critical business processes and the systems that support them
- tabletop exercises that test leadership, security operations, IT, application owners, vendors, and communications
- response games that let technical teams practice investigation, containment, recovery, and executive updates in a controlled arena
- prioritized remediation backlog with owners, evidence, risk, and validation steps

## Operating Tracks

| Track | Purpose | Threat Hound role |
| --- | --- | --- |
| Software estate review | Identify software, SaaS, workloads, integrations, owners, data classes, auth, logging, and vendor dependencies | Store review evidence, portals, findings, reports, and action proposals |
| Security capability review | Assess identity, logging, vulnerability, backup, detection, response, and admin controls per platform | Normalize findings and remediation items across providers |
| BCDR readiness | Map critical processes to applications, data stores, identities, vendors, backups, and recovery objectives | Link systems, owners, evidence, and tabletop gaps to cases/actions |
| Tabletop exercises | Exercise executive and operational response to major cyber scenarios | Seed cases, capture evidence, track decisions and after-action items |
| Response games | Practice technical investigation and response workflows with bounded tool access | Use investigation cases, MIG profiles, tool gateway, and reports |

## Software Review Data Model

The first shared TypeScript contracts for this track live in `packages/contracts/src/preparedness.ts`.

Capture this minimum profile for every important software product, SaaS platform, workload, and custom application:

- system name and aliases
- business owner and technical owner
- business process supported
- criticality: critical, high, medium, low
- data classification: public, internal, confidential, regulated, privileged
- deployment model: SaaS, cloud-hosted, on-prem, endpoint, integration, custom app
- identity provider and auth method
- privileged admin model and break-glass path
- logging and audit availability
- backup/export/recovery mechanism
- upstream and downstream dependencies
- vendor support path and contract/SLA notes
- known security findings and compensating controls
- RTO, RPO, and manual workaround
- tabletop scenario relevance

Do not collect secrets, raw customer data, private keys, or credential material as review evidence. Store references, screenshots, reports, and control-state summaries instead.

## Security Capability Review Taxonomy

Score each system with evidence for these capabilities:

| Capability | Review questions |
| --- | --- |
| Identity and access | Is SSO enforced? Is MFA enforced? Are admins separate? Are stale users removed? |
| Privileged operations | Is PIM/JIT used? Are admin actions logged? Is break-glass tested? |
| Logging and monitoring | Are security logs enabled, retained, searchable, and owned? |
| Detection and alerting | Are meaningful alerts configured? Who receives them? Are alerts tested? |
| Backup and recovery | Are backups enabled, immutable where needed, monitored, and restore-tested? |
| Data protection | Is sensitive data encrypted, classified, retained, and export-controlled? |
| Vulnerability and patching | Is there owner accountability and patch SLA evidence? |
| Integration risk | Are tokens scoped, rotated, and inventoried? Are inbound/outbound flows known? |
| Vendor and support | Is there an escalation path, SLA, contract owner, and outage playbook? |
| Operational resilience | Is there a manual workaround, degraded mode, and recovery decision path? |

Use findings for control gaps, action proposals for work that needs approval, and reports for leadership-ready summaries.

## BCDR Readiness Method

1. Define critical business services.
2. Map each service to applications, cloud resources, SaaS tools, identities, integrations, vendors, and data stores.
3. Assign RTO/RPO and minimum viable operating mode.
4. Verify backup, export, restore, and failover evidence.
5. Identify single points of failure and manual workaround gaps.
6. Convert gaps into action proposals and tabletop injects.

Minimum BCDR evidence:

- current owner list
- critical dependency map
- last successful backup or export evidence
- last restore or failover test evidence
- vendor support path
- communication tree
- degraded-mode operating procedure
- cyber-specific recovery constraints, such as forensics hold, credential reset order, and clean-room rebuild needs

## Tabletop Scenarios

Start with these scenarios:

1. Identity compromise with suspicious mailbox activity and privileged account risk.
2. Ransomware affecting file shares, backups, and endpoint fleet.
3. Cloud control-plane compromise affecting Azure resources and Cloudflare DNS/WAF.
4. Critical SaaS outage during business-critical deadline.
5. Third-party integration compromise involving API tokens or data export.
6. Public website or customer portal attack through WAF/Gateway signals.

Each scenario should define:

- exercise objective
- starting facts and assumptions
- injected alerts and business impacts
- expected decisions by role
- technical actions that are allowed, blocked, or approval-gated
- communications deliverables
- recovery targets
- after-action findings

## Response Game Loop

Use response games for technical practice after tabletop design is approved:

1. Create a Threat Hound investigation case for the scenario.
2. Add seed artifacts, such as sender, URL, account, IP, domain, resource, or ticket.
3. Select a MIG profile matching the sensitivity level.
4. Run bounded searches or mocked searches only within approved tools.
5. Record evidence, entities, hypotheses, timeline notes, and proposed actions.
6. Produce an analyst report and a leadership summary.
7. Convert gaps into tracked action proposals.

Response games must use synthetic or approved evidence unless the client explicitly approves live read-only telemetry access.

## First 30-Day Execution Plan

Week 1:

- establish owner list, critical systems list, evidence rules, and access boundaries
- run Threat Hound locally and confirm CLI/web/source readiness
- create initial software review register from existing Azure, Cloudflare, SaaS, and application knowledge

Week 2:

- review top critical systems using the capability taxonomy
- document BCDR dependencies, RTO/RPO, backups, restore evidence, and manual workarounds
- identify the first three tabletop scenarios from actual business risk

Week 3:

- run the first executive/operations tabletop
- create Threat Hound cases for the tabletop findings
- start the first response game with synthetic evidence

Week 4:

- produce the security capability and BCDR readiness report
- convert gaps into prioritized action proposals
- define the second-month integration roadmap for live read-only connectors and embedded deployment

## Readiness Exit Criteria

The client security team is ready for embedded use when:

- the top critical systems have owner, dependency, RTO/RPO, logging, backup, and recovery profiles
- at least one tabletop has been completed with after-action items
- at least one response game has been completed in Threat Hound
- all live connectors are scoped read-only or explicitly approval-gated
- all action proposals have named owners and validation steps
- leadership has a current capability/readiness report with evidence boundaries clearly marked
