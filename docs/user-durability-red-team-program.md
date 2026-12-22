# User Durability and Red-Team Validation Program

This document defines a controlled program for testing the Organization's real-world defensive durability across user space, machine space, identity, email, SaaS, cloud, and operational response. It is written for authorized internal use by the Organization's leadership, security, IT, legal, and approved external assessors.

The intent is to measure where defenses hold, where people or systems are fragile, and where defensive investment should move next. The program should be run as an intelligence operation with collection requirements, tasking, deconfliction, evidence handling, confidence grading, and after-action remediation.

## Authorization Boundary

No live activity should begin until these items are signed off:

- Executive sponsor and accountable security owner.
- Written rules of engagement with scope, dates, systems, accounts, vendors, and stop conditions.
- Legal, HR, privacy, and communications review for user-facing simulations.
- Explicit permission for each live telemetry source and production target class.
- Named incident commander and safety controller with authority to pause the exercise.
- Evidence handling policy for mailbox metadata, endpoint telemetry, user behavior, and incident artifacts.
- Deconfliction plan with managed service providers, help desk, SOC, network team, email security vendor, cloud administrators, and business leaders.

Default position: run synthetic, read-only, or observation-only tests first. Escalate to live controlled validation only after risk review.

## Non-Negotiable Safety Rules

- Do not collect real passwords, session tokens, private keys, or secrets.
- Do not deploy malware, ransomware, destructive payloads, or persistence mechanisms.
- Do not exfiltrate real data from the Organization. Use synthetic markers and approved canary files only.
- Do not bypass safety controls to prove a point.
- Do not test social pressure scenarios involving health, family emergencies, payroll threats, or other abusive coercion.
- Do not perform live remediation or account actions from an agent path without human approval.
- Do not broaden scope based on findings without written approval.
- Record every automated agent task, query, target class, and output location.

## Mission Model

### Commander's Intent

Determine how well the Organization can prevent, detect, contain, and recover from realistic insider-threat and email-driven intrusion paths without creating unnecessary business disruption or privacy risk.

### Mission Objectives

1. Identify the weakest exposure regions across users, endpoints, identity, email, SaaS, cloud, and operational response.
2. Measure practical control effectiveness, not policy existence.
3. Generate evidence-backed remediation priorities with owner, cost class, urgency, and validation method.
4. Improve user durability through measured training, reporting, workflow fixes, and targeted technical controls.
5. Validate whether current detection and response paths work under realistic pressure.

### Priority Intelligence Requirements

| PIR | Question | Decision Enabled |
| --- | --- | --- |
| PIR-1 | Which user groups are most susceptible to realistic email, identity, and workflow manipulation? | Training, conditional access, approval workflow hardening |
| PIR-2 | Which machine or identity surfaces allow the fastest path from initial access to business impact? | Endpoint, identity, and SaaS investment |
| PIR-3 | Which controls detect the operation, and how quickly? | Detection engineering and SOC process priorities |
| PIR-4 | Which business process approvals can be manipulated without technical compromise? | Finance, HR, vendor, and privileged workflow changes |
| PIR-5 | Which logs, owners, or response runbooks are missing when an incident is simulated? | Logging, ownership, and response readiness work |
| PIR-6 | Which compensating controls actually stop impact even when a user makes a mistake? | Defense-in-depth allocation |

### Essential Elements of Information

- User group, role, department, and access class.
- Delivery, open, click, report, and help-desk escalation times for simulations.
- Identity control state: MFA, conditional access, privileged access, stale accounts, risky sign-ins, impossible travel, unmanaged devices.
- Endpoint control state: managed/unmanaged status, EDR health, patch age, local admin exposure, encryption, browser posture.
- Email control state: authentication, filtering, URL rewriting, attachment detonation, impersonation rules, quarantine workflows.
- Cloud/SaaS control state: admin roles, external sharing, OAuth apps, API tokens, audit logs, backup/export paths.
- Detection timeline: first alert, first triage, first owner assignment, first containment decision, first executive update.
- Response friction: missing access, unclear owner, missing logs, false positives, approval delay, vendor delay.

## Threat Model Focus

This program focuses on plausible risks to the Organization observed in recent insider-threat and email-security incidents:

- Suspicious email leading to user interaction.
- Business email compromise and impersonation.
- Insider misuse of authorized access.
- Stale, overprivileged, or unmanaged accounts.
- Weak approval workflows for vendor, finance, data export, and admin changes.
- Endpoint exposure from unmanaged or under-managed devices.
- SaaS exposure from oversharing, weak auditability, token sprawl, and unsanctioned apps.
- Cloud and edge exposure through misconfiguration, public services, weak logging, and brittle ownership.
- Detection and response gaps under concurrent signals.

The plan intentionally avoids uncontrolled exploit chains. Where exploitation would normally be used by an external red team, this program uses approved simulations, configuration evidence, canaries, telemetry validation, and bounded proof points.

## Program Structure

| Cell | Responsibility | Output |
| --- | --- | --- |
| Mission command | Sponsor, scope, priorities, risk acceptance | Signed ROE, stop/go decisions |
| White cell | Exercise control, safety, legal/HR/privacy, deconfliction | Inject schedule, safety log |
| Red cell | Authorized adversary simulation and hypothesis testing | Findings, evidence, control bypass narratives |
| Blue cell | Detection, triage, response, containment, recovery | Timelines, tickets, action records |
| Purple cell | Shared learning, detection tuning, control validation | Control mapping, tuned detections |
| Intel fusion cell | Evidence normalization, scoring, confidence grading, reporting | Exposure map, prioritized defense plan |
| Engineering cell | Threat Hound, telemetry connectors, automation, dashboards | Cases, evidence, reports, action proposals |

## Threat Hound Operating Boundary

Threat Hound should be the evidence and operations arena for the exercise:

- Create a case per scenario or campaign.
- Bind every automated tool run to a case ID.
- Use MIG profiles to restrict sources, sensitivity, network egress, and result exposure.
- Store summaries, evidence references, entities, timelines, and proposed actions.
- Keep destructive actions and remediations as proposals until approved by humans.
- Mark every artifact with evidence boundary: synthetic, self-attested, documented, tool-observed, or live-validated.

Recommended default mapping:

| Activity | Case type | MIG profile | Boundary |
| --- | --- | --- | --- |
| Phishing simulation telemetry | suspicious-email | standard-enterprise | tool-observed |
| Suspicious sender or URL investigation | suspicious-email or suspicious-url | standard-enterprise | tool-observed |
| Insider access review | account-compromise | enterprise-sensitive | documented or live-validated |
| Endpoint exposure review | endpoint-alert | standard-enterprise | tool-observed |
| Cloud/SaaS posture review | azure-exposure or unknown | standard-enterprise | tool-observed |
| Sensitive evidence review | account-compromise or data-exfiltration | local-only or enterprise-sensitive | restricted |

## Agentic Automation Strategy

Agents may accelerate collection, normalization, comparison, scoring, and reporting. They must not autonomously attack users or systems.

### Approved Agent Classes

| Agent | Purpose | Allowed actions | Blocked actions |
| --- | --- | --- | --- |
| Scope agent | Build target inventory from approved systems and user groups | Read approved rosters, systems, app inventories | Expand scope without approval |
| Email simulation agent | Coordinate approved user durability campaigns | Generate benign simulation content, track delivery/click/report metadata | Collect credentials, send coercive lures |
| Identity posture agent | Review identity exposure | Query approved identity reports and logs | Disable users, reset passwords, activate PIM |
| Endpoint posture agent | Review device durability | Summarize EDR/MDM/patch posture | Execute payloads, isolate devices |
| SaaS exposure agent | Review sharing, OAuth, admins, auditability | Analyze approved SaaS exports | Access content bodies without approval |
| Cloud posture agent | Review Azure/Cloudflare posture | Run read-only posture checks | Modify resources, firewall rules, DNS, WAF |
| Detection QA agent | Compare simulated activity to alerts and tickets | Correlate timelines, identify missing alerts | Tune detections without approval |
| Report agent | Produce leadership and technical reports | Draft findings, scorecards, backlog | Hide uncertainty or overstate confidence |
| Skeptic agent | Challenge findings and evidence quality | Flag weak evidence, missing validation | Override mission command |

### Automation Guardrails

- Every agent run needs case ID, scope ID, reason code, source list, max result count, and TTL.
- All production queries must be read-only.
- All user-facing tests must be pre-approved and rate limited.
- Human approval is required for any account, endpoint, email, DNS, firewall, WAF, or SaaS mutation.
- Any finding with privacy, HR, or legal sensitivity must be routed to the white cell before broad distribution.
- Reports must separate confirmed evidence from inferred risk.

## User Durability Test Plan

User durability measures whether people, workflows, and compensating controls resist realistic pressure.

### User Cohorts

Define cohorts before testing:

- Executives and executive assistants.
- Finance, payroll, and procurement.
- IT administrators and help desk.
- GIS/product/engineering users with access to sensitive project data.
- Field operations users.
- Sales/customer operations users.
- New hires and contractors.
- High-risk users from prior incidents, if HR/legal approves inclusion.

Use minimum necessary personal data. Report by cohort unless named reporting is explicitly approved for high-risk administrative roles.

### Campaign Families

| Family | Defensive question | Safe test method | Primary metrics |
| --- | --- | --- | --- |
| Impersonation | Do users detect executive/vendor impersonation? | Benign simulated emails and workflow prompts | Report rate, click rate, approval escalation |
| Credential pressure | Do users attempt login to fake prompts? | Training landing page with no password field | Click rate, abandon rate, report rate |
| Attachment handling | Are attachments opened or reported? | Harmless tracking document or blocked attachment simulation | Open rate, EDR/email alerting, report rate |
| Link handling | Are rewritten links and user decisions observable? | Benign URL to internal simulation page | Click rate, time to click, browser warnings |
| Approval workflow | Can a process be manipulated without technical compromise? | Tabletop or shadow approval simulation | Escalation rate, control challenge rate |
| Help desk social engineering | Are reset/change processes resilient? | Scripted request to help desk within ROE | Verification adherence, escalation quality |
| Insider misuse | Are unusual access patterns noticed? | Synthetic account or canary data access events | Alerting, owner notification, triage time |

### User Metrics

| Metric | Definition | Use |
| --- | --- | --- |
| Report rate | Users who report simulation through approved channel | Training and awareness durability |
| Susceptibility rate | Users who click, open, or proceed with unsafe workflow | Exposure sizing |
| Fast-report rate | Reports within 15 minutes | Early warning capacity |
| Repeat-risk rate | Same cohort or user fails repeated scenarios | Targeted intervention |
| Process-challenge rate | Users verify requests through trusted secondary channel | Workflow resilience |
| Compensating-control save | Security control blocks impact after user mistake | Defense-in-depth value |
| User friction notes | Confusion, tooling gaps, unclear policy, reporting UX issues | Fixes beyond training |

### User Scoring

Score by cohort, not as a public shame list.

| Score | Meaning |
| --- | --- |
| 5 | Durable: high reporting, low unsafe interaction, strong process challenge |
| 4 | Managed: some unsafe interaction, controls and reporting catch most issues |
| 3 | Mixed: meaningful unsafe interaction and inconsistent reporting |
| 2 | Fragile: high unsafe interaction or low reporting |
| 1 | Critical: repeated unsafe actions in privileged or sensitive workflows |

## Machine Space Test Plan

Machine durability measures whether endpoints, identities, networks, cloud services, and SaaS systems can prevent, detect, or contain realistic misuse.

### Exposure Regions

| Region | Defensive question | Safe validation |
| --- | --- | --- |
| Identity | Are accounts, MFA, admin roles, and conditional access resilient? | Read-only identity posture review, risky-sign-in simulations where supported |
| Email | Are spoofing, impersonation, links, attachments, and quarantine paths effective? | Approved simulations and telemetry correlation |
| Endpoints | Are devices managed, patched, encrypted, EDR-covered, and least-privileged? | MDM/EDR inventory and approved benign detection tests |
| SaaS | Are admin roles, sharing, OAuth apps, audit logs, and exports controlled? | SaaS exports, audit-log review, canary sharing tests |
| Azure/cloud | Are resources private, logged, backed up, tagged, and owned? | Threat Hound audit, Defender findings, configuration validation |
| Cloudflare/edge | Are DNS, WAF, Access, Gateway, and logs aligned? | Read-only posture checks and event search |
| Data | Is sensitive data classified, backed up, monitored, and recoverable? | Canary files, DLP policy validation, restore evidence review |
| CI/CD and code | Are repos, secrets, branch controls, and service credentials protected? | Read-only repo/config review and secret-scanning evidence |

### Machine Metrics

| Metric | Definition |
| --- | --- |
| Prevented | Control blocked the simulated behavior before impact |
| Detected | Control generated useful signal within expected time |
| Investigable | Logs were sufficient to reconstruct what happened |
| Contained | Response path could isolate account, device, message, token, or resource |
| Recoverable | Restore, rollback, or re-enable path exists and is tested |
| Owner-known | System and business owners were known and reachable |
| Drift | Current state differs from intended policy or baseline |

### Machine Scoring

Use a 0-100 machine exposure score per region:

```text
machine_exposure =
  25 * exploitable_surface
+ 20 * privilege_impact
+ 20 * detection_gap
+ 15 * response_gap
+ 10 * recoverability_gap
+ 10 * owner_or_logging_gap
```

Score each component from 0.0 to 1.0. Higher score means higher exposure and stronger claim for investment.

## Red-Team / Purple-Team Campaign Plan

The campaign should run in escalating phases. Do not advance phases automatically.

### Phase 0: Preparation and Baseline

Objectives:

- Confirm authorization, scope, and stop conditions.
- Build user cohorts and machine exposure inventory.
- Confirm telemetry sources, log retention, and owners.
- Establish reporting channel and user support path.
- Create Threat Hound case templates and scoring workbook.

Evidence:

- ROE and scope.
- Asset and user cohort register.
- Baseline security posture report.
- Baseline detection and response runbooks.

Exit criteria:

- White cell approves Phase 1.
- Blue cell knows exercise window, unless blind testing is explicitly approved.
- Emergency pause process is tested.

### Phase 1: Passive and Read-Only Reconnaissance

Objectives:

- Identify exposure from approved internal inventories and external public signals.
- Measure control coverage without touching users.
- Build first exposure map.

Allowed methods:

- Threat Hound read-only posture reports.
- Defender, Proofpoint, Okta, Cloudflare, Azure, SaaS, EDR, MDM, and ticket export review where approved.
- External attack-surface inventory from approved tools.
- Public OSINT limited to company-owned public presence.

Blocked methods:

- Credential attacks.
- Exploit attempts.
- Unapproved scanning.
- Contacting users.

Exit criteria:

- Exposure map reviewed.
- Test hypotheses selected.
- Phase 2 user simulations approved.

### Phase 2: User Durability Simulations

Objectives:

- Measure human and workflow durability under benign, realistic conditions.
- Validate reporting and security awareness channels.
- Identify where compensating controls prevent impact.

Allowed methods:

- Approved phishing simulations that do not collect credentials.
- Approved impersonation and workflow challenge simulations.
- Approved help desk verification tests.
- Synthetic vendor/payment/change-request tabletop injects.

Blocked methods:

- Credential capture.
- Abusive coercion.
- Real financial, payroll, HR, legal, or customer-impacting changes.
- Public embarrassment or broad named-user reporting.

Exit criteria:

- Cohort-level scorecard produced.
- High-risk workflow gaps converted to action proposals.
- Blue cell validates alert/report handling.

### Phase 3: Machine Durability Validation

Objectives:

- Validate whether technical controls hold when users or synthetic accounts interact with benign test artifacts.
- Confirm endpoint, email, identity, SaaS, and cloud telemetry.
- Confirm response runbooks and ownership.

Allowed methods:

- Benign detection tests using approved vendor-supported test strings or simulation features.
- Canary file, canary link, and synthetic account activity within approved systems.
- Read-only cloud/SaaS posture validation.
- Controlled EDR/MDM health checks.
- Approved backup and restore evidence review.

Blocked methods:

- Malware execution.
- Persistence.
- Destructive exploitation.
- Lateral movement.
- Real data exfiltration.
- Privilege escalation outside a lab or explicitly approved test tenant.

Exit criteria:

- Control validation matrix completed.
- Detection timeline and response friction documented.
- Phase 4 purple-team tuning approved.

### Phase 4: Detection and Response Exercise

Objectives:

- Test whether the Organization detects, triages, communicates, and contains a realistic multi-signal incident.
- Exercise leadership updates and technical handoffs.
- Convert findings into durable response improvements.

Allowed methods:

- Multi-inject tabletop with selected live telemetry signals.
- Synthetic account or canary activity.
- Case creation, evidence capture, and action proposal workflow in Threat Hound.
- Human-approved containment drills against test accounts or test devices.

Blocked methods:

- Unapproved production account disablement.
- Broad mailbox searches without policy approval.
- Live remediation directly from agents.

Exit criteria:

- Timeline completed from first signal to final report.
- Detection gaps turned into engineering tasks.
- Response process gaps assigned to owners.

### Phase 5: Remediation Validation

Objectives:

- Verify that fixes actually reduce measured exposure.
- Confirm training, controls, detections, and runbooks improved durability.

Allowed methods:

- Repeat selected simulations.
- Control-state diff review.
- Detection replay or vendor-supported simulation.
- Case/report comparison against baseline.

Exit criteria:

- Before/after scorecard.
- Defense allocation recommendation.
- Next-quarter test backlog.

## Scenario Catalog

Start with scenarios that match recent incidents at the Organization and likely business impact.

| Scenario | Primary surface | Test mode | Success criteria |
| --- | --- | --- | --- |
| Executive/vendor impersonation | Email and workflow | User simulation | Users report, finance/procurement challenges request, email controls flag pattern |
| Fake credential prompt | Email and identity | Benign landing page | No credentials collected, users report, identity controls provide compensating protection |
| Suspicious attachment | Email and endpoint | Harmless file simulation | Email/endpoint controls alert, users report, SOC can trace recipients |
| Help desk reset request | Identity and process | Scripted call/chat/email | Help desk follows verification and escalates exceptions |
| Insider unusual access | Identity/SaaS/data | Synthetic account and canary files | Logs show access, owner alerted, triage path works |
| OAuth consent risk | SaaS/identity | Review plus blocked test app where approved | Risky app consent is blocked or alerted |
| Cloud exposed resource | Azure/cloud | Read-only posture review | Public exposure, owner, logging, and remediation path are known |
| Edge event burst | Cloudflare/email | Synthetic or replayed event | WAF/Gateway signals are searchable and triaged |
| Endpoint without coverage | Endpoint | Inventory validation | Unmanaged or unhealthy devices are identified and owned |
| Backup/recovery decision | BCDR | Tabletop and evidence review | Restore owner, RTO/RPO, and clean recovery path are known |

## Scoring Model

### Control Effectiveness

| Rating | Meaning |
| --- | --- |
| Validated | Control stopped or detected the simulated behavior with useful evidence |
| Managed | Control exists and likely works, but validation was partial |
| Partial | Control works for some users/systems but has meaningful gaps |
| Weak | Control exists mostly on paper or is inconsistently applied |
| Missing | No meaningful control or evidence found |

### Defense Allocation Index

Use this index to rank remediation:

```text
defense_allocation_priority =
  0.30 * likelihood
+ 0.25 * business_impact
+ 0.20 * control_gap
+ 0.15 * detection_or_response_gap
+ 0.10 * remediation_leverage
```

Where:

- `likelihood` is based on observed simulation results, recent incidents, and exposure count.
- `business_impact` is based on affected process, data class, privilege level, and recovery burden.
- `control_gap` is prevention weakness.
- `detection_or_response_gap` is the time and evidence gap after activity occurs.
- `remediation_leverage` rewards fixes that reduce several risks at once.

### Confidence Grading

| Grade | Evidence quality |
| --- | --- |
| A | Live-validated, repeatable, with logs and owner confirmation |
| B | Tool-observed with strong telemetry, but not repeated |
| C | Documented configuration or exported report only |
| D | Self-attested or inferred |
| E | Hypothesis requiring validation |

Leadership reporting should not mix high-confidence and low-confidence findings without labeling them.

## Deliverables

### Executive Deliverable

- One-page mission summary.
- Heat map of user and machine exposure regions.
- Top 10 defense allocation recommendations.
- Critical decisions needed from leadership.
- Residual risk and confidence notes.

### Security and IT Deliverable

- Full findings register.
- Evidence references and confidence grades.
- Detection timeline and response friction analysis.
- Control validation matrix.
- Prioritized remediation backlog.
- Retest plan.

### User Durability Deliverable

- Cohort-level scorecard.
- Reporting and training friction notes.
- Workflow hardening recommendations.
- Targeted enablement plan.

### Threat Hound Deliverable

- Case records for each scenario.
- Evidence and entity summaries.
- Action proposals with owners and required approvals.
- Report exports for risk, security, remediation, and SRE posture.

## First 10-Day Execution Sprint

Day 1:

- Confirm sponsor, safety controller, white cell, red cell, blue cell, and legal/HR/privacy reviewers.
- Draft ROE and scope.
- Define stop conditions.

Day 2:

- Build user cohorts and machine exposure register.
- Confirm telemetry sources and data boundaries.
- Create Threat Hound case taxonomy.

Day 3:

- Run baseline read-only posture exports.
- Confirm email reporting channel and SOC ticket flow.
- Confirm identity, endpoint, email, SaaS, Cloudflare, Azure, and backup owners.

Day 4:

- Select first three scenarios.
- Build benign user simulations.
- Prepare blue-cell detection expectations.

Day 5:

- Execute small pilot against internal security/IT cohort.
- Verify tracking, evidence capture, alerting, and report quality.
- Fix instrumentation problems before wider testing.

Days 6-7:

- Run first approved user durability campaign.
- Run machine posture validation for same exposure themes.
- Open Threat Hound cases and capture evidence.

Day 8:

- Run response exercise using signals from the campaign.
- Measure triage, owner assignment, containment decisions, and communications.

Day 9:

- Score user cohorts and machine regions.
- Draft findings and action proposals.
- Conduct purple-team review.

Day 10:

- Deliver executive brief, technical report, and remediation backlog.
- Approve retest plan and next campaign.

## Immediate Threat Hound Setup Checklist

Use this checklist before live production testing:

```bash
npm install
npm run stack:up
npm run migrate
npm run start --workspace @threat-hound/cli -- status
npm run start --workspace @threat-hound/cli -- sources
npm run start --workspace @threat-hound/cli -- providers status --json
npm run start --workspace @threat-hound/cli -- report export risk --format md
npm run start --workspace @threat-hound/cli -- report export security --format md
```

If Docker Postgres is used and `localhost:5432` is occupied by another service, set `DATABASE_URL` to the explicit Docker/container Postgres endpoint before DB-backed CLI commands.

For case-based dry runs:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate start \
  --type suspicious-email \
  --seed sender=simulation@example.test \
  --ticket DURABILITY-DRYRUN \
  --provider proofpoint

DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate show DURABILITY-DRYRUN

npm run start --workspace @threat-hound/cli -- mig profiles list
```

Do not start live MIG sessions or production telemetry searches until ROE approval is complete.

## Stop Conditions

Pause the exercise immediately if any of the following occur:

- Production outage or material performance impact.
- Evidence of real active compromise unrelated to the simulation.
- User distress, HR escalation, or privacy concern.
- Scope boundary ambiguity.
- Tooling collects secrets, sensitive content, or data outside policy.
- Vendor, MSP, or SOC cannot deconflict exercise activity.
- A planned test could affect payroll, finance movement, customer delivery, legal hold, or regulated data.

## Defense Allocation Themes

Expect remediation to cluster into these investment lanes:

- Email authentication, impersonation protection, URL/attachment controls, and user reporting workflow.
- Conditional access, MFA hardening, privileged access management, stale account cleanup, and admin separation.
- Endpoint management coverage, local admin reduction, EDR health, patch discipline, browser controls.
- SaaS sharing governance, OAuth app governance, admin role review, audit log retention.
- Cloud posture remediation, public exposure reduction, diagnostic logging, backup evidence, tagging and ownership.
- Detection engineering for user-reported phishing, risky sign-ins, impossible travel, suspicious OAuth consent, data export, mailbox rules, endpoint health drift, and edge security events.
- Response runbooks, ownership maps, executive communication templates, vendor escalation paths, and tabletop cadence.

## Final Readiness Criteria

The program is operating effectively when the Organization can answer these questions with evidence:

- Which user groups are most exposed and why?
- Which machine or identity regions create the largest business impact path?
- Which controls prevented impact after a user mistake?
- Which signals were detected, missed, delayed, or unowned?
- Which logs were missing when investigators needed them?
- Which fixes reduce the most exposure per dollar or hour invested?
- Which findings were live-validated versus inferred?
- What changed after remediation, and did retesting prove it?
