# Threat Procedure Library

This library defines Threat Hound procedures for the threat categories requested by the Organization's security engineering:

- insider threats
- internal fraud
- external fraud
- business email compromise
- confirmed malware execution on a device
- DLP incidents

Each procedure has two lanes:

- **Response lane**: how the Organization should triage, investigate, contain, recover, and report the threat.
- **Simulation lane**: how the Organization can safely validate defenses offensively with authorization, synthetic artifacts, canaries, and non-destructive tests.

The simulation lane is for approved red-team and purple-team validation. It must not collect credentials, execute malware, exfiltrate real data, create real financial movement, or mutate production systems without human approval.

## Shared Operating Rules

Before running any live procedure or simulation:

- Create a Threat Hound case.
- Bind all seeds, evidence, tool invocations, and action proposals to the case ID.
- Confirm scope, time window, target cohort, telemetry sources, and stop conditions.
- Use the minimum viable MIG profile and data sources.
- Prefer synthetic evidence, canary users, canary files, test accounts, and vendor-supported simulation features.
- Mark evidence as synthetic, documented, tool-observed, or live-validated.
- Keep containment and remediation actions as approval-gated proposals until the incident commander approves.
- Route HR, privacy, legal, employee-relations, and law-enforcement-sensitive material through the white cell.

Recommended case creation pattern:

```bash
DATABASE_URL=postgres://inventory:inventory@localhost:5432/inventory \
npm run start --workspace @threat-hound/cli -- investigate start \
  --type <case-type> \
  --seed <seed> \
  --ticket <ticket-id> \
  --provider <azure|cloudflare|okta|proofpoint> \
  --mig <profile>
```

If the local Docker Postgres endpoint is not `localhost:5432`, set `DATABASE_URL` to the explicit container endpoint before DB-backed commands.

## Case Type Map

| Procedure | Threat Hound case type | Primary providers | Recommended MIG profile |
| --- | --- | --- | --- |
| Insider threats | `insider-threat` | okta, azure, proofpoint | `enterprise-sensitive` |
| Internal fraud | `internal-fraud` | okta, proofpoint, azure | `enterprise-sensitive` |
| External fraud | `external-fraud` | proofpoint, okta, azure | `standard-enterprise` |
| BEC | `business-email-compromise` | proofpoint, okta | `standard-enterprise` |
| Confirmed malware execution | `malware-execution` | azure, okta, proofpoint | `enterprise-sensitive` |
| DLP | `dlp-incident` | proofpoint, okta, azure | `enterprise-sensitive` |

## Shared Evidence Classes

| Evidence class | Examples | Boundary |
| --- | --- | --- |
| Identity | user, group, role, MFA, conditional access, sign-in, admin action | tool-observed or live-validated |
| Email | sender, recipient, message trace, URL click, attachment verdict, quarantine | tool-observed |
| Endpoint | device, user session, EDR alert, isolation status, patch/MDM state | tool-observed |
| SaaS | sharing event, export event, OAuth app, admin action, audit log | tool-observed |
| Cloud | resource, public exposure, diagnostic logs, Defender finding | tool-observed |
| Data | canary file, DLP event, label, location, data class | synthetic or tool-observed |
| Process | approval request, ticket, vendor change, payroll or payment workflow | documented |
| Human report | user report, help desk escalation, manager notification | documented |

## Shared Action Proposal Types

Use existing Threat Hound action proposals where possible:

| Action proposal | Use when |
| --- | --- |
| `block-sender` | Sender or impersonation domain should be blocked |
| `block-url` | URL should be blocked or added to safe browsing controls |
| `purge-message` | Known malicious or fraudulent email reached mailboxes |
| `disable-account` | Account compromise, insider misuse, or emergency suspension is approved |
| `force-password-reset` | Credentials may be compromised or session integrity is uncertain |
| `isolate-device` | Device is suspected compromised and isolation is approved |
| `cloudflare-gateway-block` | Domain, URL, or destination should be blocked at Gateway |
| `cloudflare-waf-rule` | Edge rule should be changed after review |
| `azure-remediation` | Cloud or identity posture fix needs tracked work |
| `create-detection` | Detection, alert, dashboard, or report rule needs engineering |

## Procedure: Insider Threats

### Response Lane

Use this procedure when an employee, contractor, vendor user, or privileged account may be misusing authorized access.

Threat Hound case:

```bash
npm run start --workspace @threat-hound/cli -- investigate start \
  --type insider-threat \
  --seed user=<user-or-account> \
  --ticket IR-INSIDER-<id> \
  --provider okta \
  --mig enterprise-sensitive
```

Triage:

- Confirm whether the report is behavioral, technical, HR-driven, or audit-driven.
- Establish legal, HR, and privacy handling before broad evidence collection.
- Identify account, role, manager, device, business system, data classes, and recent access changes.
- Preserve relevant logs and tickets before retention windows expire.
- Separate confirmed facts from suspicion, rumor, or inferred intent.

Evidence to collect:

- Identity sign-ins, MFA events, conditional access results, group changes, admin role grants, account lifecycle events.
- Endpoint ownership, device health, EDR status, recent alerts, and local admin state.
- SaaS and file-sharing audit logs for unusual export, sharing, deletion, mailbox rules, or OAuth consent.
- Email forwarding, mailbox rule, delegated access, and suspicious external recipient evidence.
- Cloud access, privileged operations, secret-store access metadata, and resource modifications.
- HR/legal-approved business process evidence, such as approval workflow changes or unusual vendor/customer data access.

Containment options:

- Increase monitoring and preserve evidence.
- Remove excessive access or stale group membership.
- Revoke sessions and require password reset.
- Disable account only after HR/legal and incident commander approval.
- Isolate device only when compromise or evidence preservation requires it.

Action proposals:

- `disable-account` for approved emergency suspension.
- `force-password-reset` for session or credential uncertainty.
- `isolate-device` for compromised or evidence-sensitive endpoint.
- `azure-remediation` for privilege, logging, or access-control drift.
- `create-detection` for suspicious export, impossible travel, or abnormal access pattern.

Exit criteria:

- Account and data access timeline is documented.
- Business impact and affected data classes are known.
- HR/legal disposition is tracked separately from technical findings.
- Technical containment is complete or formally risk-accepted.
- Monitoring or detection gaps are added to backlog.

### Simulation Lane

Goal: validate whether the Organization detects suspicious authorized access without accusing or targeting real people.

Approved simulation methods:

- Use a synthetic user or controlled test account with pre-approved access.
- Access approved canary files, canary folders, or canary SaaS records.
- Generate unusual but benign login patterns where identity tooling supports safe simulation.
- Perform approved audit-log-visible actions such as test file access, test export, test share, or test admin-role review.
- Run tabletop injects for manager, HR, security, and IT decision paths.

Blocked simulation methods:

- Using a real employee's account without explicit authorization.
- Covert collection of private employee content.
- Real data exfiltration.
- Credential capture.
- Unauthorized privilege escalation or persistence.

Simulation metrics:

- Time to alert.
- Time to identify owner and manager path.
- Logs sufficient to reconstruct activity.
- Whether DLP, SaaS, identity, and endpoint signals correlate.
- Whether HR/legal escalation path is clear.

## Procedure: Internal Fraud

### Response Lane

Use this procedure when an insider at the Organization may be abusing internal authority, workflow trust, expense, payroll, procurement, vendor, timekeeping, inventory, or customer-data processes.

Threat Hound case:

```bash
npm run start --workspace @threat-hound/cli -- investigate start \
  --type internal-fraud \
  --seed user=<user-or-workflow-owner> \
  --ticket IR-FRAUD-INT-<id> \
  --provider okta \
  --mig enterprise-sensitive
```

Triage:

- Confirm the suspected business process and transaction type.
- Identify whether the concern is financial, data, access, procurement, payroll, vendor, or operational fraud.
- Freeze destructive assumptions. Treat the case as evidence preservation until facts support a conclusion.
- Engage finance, HR, legal, and the business owner early.
- Preserve tickets, approvals, audit logs, workflow records, and communications under approved policy.

Evidence to collect:

- Approval chain, ticket history, business system logs, and workflow changes.
- Identity and role changes around the transaction window.
- Vendor master data changes, bank/payment instruction change records, invoice records, or purchase order metadata.
- Email or Teams/Slack evidence only through approved legal/privacy paths.
- Endpoint and SaaS export logs if data movement is suspected.
- Prior exceptions, override patterns, and segregation-of-duties gaps.

Containment options:

- Pause the affected workflow or require second approver.
- Disable risky approval shortcuts.
- Remove temporary or excessive workflow permissions.
- Preserve transaction records.
- Escalate to HR/legal for employee handling.

Action proposals:

- `disable-account` only after HR/legal and incident commander approval.
- `force-password-reset` when account compromise cannot be ruled out.
- `azure-remediation` for identity, group, or workflow control gaps.
- `create-detection` for risky transaction, approval bypass, or high-risk master-data change.

Exit criteria:

- Affected workflow and transaction scope are known.
- Financial, data, and operational impact are documented.
- Segregation-of-duties and approval-control gaps are identified.
- Remediation owner is named.

### Simulation Lane

Goal: test whether internal controls catch suspicious activity before business impact.

Approved simulation methods:

- Run a shadow transaction with no real payment, payroll, vendor, or customer impact.
- Submit a clearly controlled test invoice, expense, vendor-change, or approval request through a pre-approved channel.
- Test whether approvers verify unusual requests through trusted secondary channels.
- Use tabletop injects for finance, HR, procurement, and business owners.
- Use synthetic accounts and synthetic transaction IDs.

Blocked simulation methods:

- Real money movement.
- Real payroll or vendor master-data changes.
- Coercive social pressure.
- Framing a real employee as the simulated bad actor without HR/legal approval.

Simulation metrics:

- Approval challenge rate.
- Time to escalation.
- Whether dual-control rules hold.
- Whether ticketing and audit trail preserve enough evidence.
- Whether business owners know how to pause the process.

## Procedure: External Fraud

### Response Lane

Use this procedure for fraud originating outside the Organization, including fake vendor requests, fake customer communications, invoice fraud, impersonated partners, payment redirection, support scams, or malicious third-party workflows.

Threat Hound case:

```bash
npm run start --workspace @threat-hound/cli -- investigate start \
  --type external-fraud \
  --seed sender=<sender-or-domain> \
  --ticket IR-FRAUD-EXT-<id> \
  --provider proofpoint \
  --mig standard-enterprise
```

Triage:

- Identify sender, domain, claimed organization, recipient cohort, and requested action.
- Determine whether money, data, credentials, vendor records, customer records, or access changes were requested.
- Search for similar messages, URLs, attachments, and domains across approved email telemetry.
- Validate whether any user engaged, replied, clicked, forwarded, or escalated.
- Notify finance, procurement, account management, or customer operations if their workflows are involved.

Evidence to collect:

- Message trace, sender authentication, headers summary, recipient list, quarantine status, URL click events, attachment verdict.
- Related domains, URLs, IPs, brand impersonation signals, and external OSINT summaries.
- Ticketing, user reports, and help desk records.
- Workflow records for vendor, payment, support, customer, or access-change requests.

Containment options:

- Block sender, domain, URL, or attachment indicator.
- Purge delivered messages.
- Notify targeted users and workflow owners.
- Pause requested workflow until verified out-of-band.
- Add detection for repeated sender/domain/brand pattern.

Action proposals:

- `block-sender`
- `block-url`
- `purge-message`
- `cloudflare-gateway-block`
- `create-detection`

Exit criteria:

- Recipient and engagement scope are known.
- Workflow impact is ruled out or contained.
- Related messages are purged or quarantined.
- Detection and user advisories are updated.

### Simulation Lane

Goal: validate resilience against outside fraud requests without creating real business movement.

Approved simulation methods:

- Send benign simulated external fraud emails to approved cohorts.
- Use test vendor, test invoice, test payment-change, or test support-request artifacts.
- Route to training or reporting pages that collect no credentials.
- Test out-of-band verification expectations.
- Run replay tabletop using historical fraud indicators with sanitized data.

Blocked simulation methods:

- Real bank, payroll, vendor, customer, or legal instruction changes.
- Credential collection.
- Threatening or abusive lures.
- Impersonating regulated authorities or emergency situations.

Simulation metrics:

- Report rate and time to report.
- Approval challenge rate.
- Email control detection and quarantine behavior.
- Time to purge or block.
- Workflow owner response quality.

## Procedure: Business Email Compromise

### Response Lane

Use this procedure for suspected or confirmed mailbox compromise, executive/vendor impersonation, mailbox rule abuse, suspicious forwarding, reply-chain hijack, payment redirection, or credential-driven email fraud.

Threat Hound case:

```bash
npm run start --workspace @threat-hound/cli -- investigate start \
  --type business-email-compromise \
  --seed sender=<sender-or-account> \
  --ticket IR-BEC-<id> \
  --provider proofpoint \
  --mig standard-enterprise
```

Triage:

- Determine whether the mailbox is compromised, spoofed, impersonated, or merely targeted.
- Identify affected accounts, recipients, conversations, domains, URLs, attachments, and requested business action.
- Check for mailbox rules, forwarding, delegated access, suspicious OAuth grants, new devices, risky sign-ins, and session anomalies.
- Verify whether any payment, vendor, credential, data, or access-change workflow was touched.
- Preserve message and identity evidence before remediation changes state.

Evidence to collect:

- Email events, message trace, URL clicks, attachment verdict, quarantine and purge status.
- Identity sign-ins, MFA prompts, token/session events, OAuth consent, conditional access results.
- Mailbox forwarding rules, suspicious inbox rules, delegated access, recent password or MFA changes.
- User reports and help desk tickets.
- Finance/procurement/vendor/customer operation workflow records.

Containment options:

- Revoke sessions.
- Force password reset.
- Remove malicious mailbox rules or forwarding after capture.
- Purge malicious messages.
- Block sender, domain, URL, or OAuth application.
- Require verified out-of-band confirmation for affected business process.

Action proposals:

- `force-password-reset`
- `block-sender`
- `block-url`
- `purge-message`
- `disable-account` for emergency account control only when approved.
- `create-detection`

Exit criteria:

- Compromise versus impersonation is classified.
- Affected mailbox, message, and workflow scope are known.
- Persistence paths are removed.
- Business workflow impact is resolved.
- Detections cover repeat patterns.

### Simulation Lane

Goal: validate whether users, email controls, identity controls, and workflows resist BEC.

Approved simulation methods:

- Benign executive/vendor impersonation emails.
- Safe reply-chain or vendor-change tabletop inject using synthetic records.
- Test landing page with no credential field.
- Synthetic mailbox-rule detection test where supported by the mail platform and approved.
- OAuth consent risk tabletop or blocked test app in an isolated tenant/test scope.

Blocked simulation methods:

- Credential harvesting.
- Real mailbox compromise.
- Secret or token collection.
- Real payment or vendor record changes.
- Unauthorized mailbox rule changes.

Simulation metrics:

- Click/reply/report rate.
- Out-of-band verification rate.
- Time to alert on risky identity/mailbox signal.
- Whether mailbox rule/OAuth risks are visible.
- Purge and containment time.

## Procedure: Confirmed Malware Execution on a Device

### Response Lane

Use this procedure when malware execution is confirmed or strongly indicated by EDR, endpoint logs, email attachment detonation, user report, or device behavior.

Threat Hound case:

```bash
npm run start --workspace @threat-hound/cli -- investigate start \
  --type malware-execution \
  --seed device=<hostname-or-device-id> \
  --ticket IR-MALWARE-<id> \
  --provider azure \
  --mig enterprise-sensitive
```

Triage:

- Confirm detection source, affected device, signed-in user, first seen time, process or alert family, and business criticality.
- Determine whether the device is managed, encrypted, EDR-covered, and currently online.
- Identify likely entry path: email attachment, download, browser, removable media, remote access, or software supply chain.
- Check whether credentials, sessions, privileged tokens, file shares, or SaaS access may be exposed.
- Preserve endpoint evidence before wipe/rebuild decisions.

Evidence to collect:

- EDR alert summary, process tree summary, file hash, detection name, device timeline, user sessions.
- Email attachment or URL evidence when email is the suspected vector.
- Identity sign-ins and risky session evidence after execution.
- Network destination summaries, DNS/Gateway events, Cloudflare or firewall events.
- Device management status, patch state, local admin state, encryption state.

Containment options:

- Isolate the device after approval or according to emergency IR policy.
- Revoke user sessions if credential exposure is plausible.
- Force password reset for affected user or privileged account.
- Block hash, URL, sender, or destination where supported.
- Preserve forensic image or vendor evidence if required.
- Rebuild device after evidence and containment decisions.

Action proposals:

- `isolate-device`
- `force-password-reset`
- `block-url`
- `block-sender`
- `cloudflare-gateway-block`
- `create-detection`

Exit criteria:

- Device containment decision is complete.
- Scope of affected user, device, and data access is known.
- Initial vector is confirmed or documented as unknown.
- Credential exposure is ruled out or remediated.
- Detection and prevention gaps are logged.

### Simulation Lane

Goal: validate endpoint, email, identity, and response controls without executing malware.

Approved simulation methods:

- Use vendor-supported EDR simulation features or safe test artifacts.
- Use a lab or sacrificial test device where endpoint team has approved the activity.
- Use a harmless attachment simulation through the email security platform.
- Use canary URL or domain access that should trigger Gateway/DNS/EDR telemetry.
- Run a tabletop inject that states malware execution is confirmed and tests containment decisions.

Blocked simulation methods:

- Real malware execution.
- Persistence, lateral movement, credential dumping, or destructive payloads.
- Unapproved endpoint isolation of production devices.
- Testing on unmanaged personal devices.

Simulation metrics:

- Time to EDR alert.
- Whether email, endpoint, identity, and network signals correlate.
- Time to incident owner assignment.
- Time to isolation decision.
- Whether rebuild/recovery path is clear.

## Procedure: DLP

### Response Lane

Use this procedure for suspected or confirmed sensitive-data movement, policy violation, external sharing, mass download, removable-media transfer, email exfiltration, SaaS export, public link creation, or data classification failure.

Threat Hound case:

```bash
npm run start --workspace @threat-hound/cli -- investigate start \
  --type dlp-incident \
  --seed file=<canary-or-data-object-id> \
  --ticket IR-DLP-<id> \
  --provider okta \
  --mig enterprise-sensitive
```

Triage:

- Identify data class, source system, owner, user, destination, transfer method, and event time.
- Determine whether the data is public, internal, confidential, regulated, privileged, customer, employee, or legal-sensitive.
- Confirm whether the event is a policy violation, business-approved transfer, misclassification, or account compromise.
- Engage data owner, legal/privacy, HR, and incident commander when regulated or employee/customer data is possible.
- Preserve DLP, SaaS, identity, endpoint, and email evidence.

Evidence to collect:

- DLP alert summary, matched data classification, policy, action, and destination.
- File/object metadata, label, owner, location, sharing state, external recipient, and access timeline.
- Email events, attachment metadata, URL click, quarantine or block status.
- SaaS download, share, export, public link, and OAuth app events.
- Endpoint removable media, browser upload, print, sync, or local copy indicators where available.
- Identity sign-in and account risk around the event.

Containment options:

- Remove external share or public link after evidence capture.
- Revoke sessions and reset password if compromise is plausible.
- Block destination, domain, URL, or external recipient.
- Quarantine or purge outbound messages where supported.
- Apply or correct sensitivity label and retention policy.
- Notify data owner, privacy, legal, and affected business owner.

Action proposals:

- `block-url`
- `block-sender`
- `purge-message`
- `force-password-reset`
- `disable-account` only with incident commander approval.
- `cloudflare-gateway-block`
- `azure-remediation`
- `create-detection`

Exit criteria:

- Data class, volume, and recipient/destination scope are known.
- Exposure is contained or formally accepted.
- Legal/privacy notification requirements are assessed.
- Control gap is classified: policy, label, sharing, identity, endpoint, SaaS, or process.
- Retest plan exists for the failed control.

### Simulation Lane

Goal: validate DLP visibility and containment without exposing real sensitive data.

Approved simulation methods:

- Use synthetic canary files with approved fake data markers.
- Share, download, upload, or email synthetic files within approved scope.
- Create a temporary controlled public link to a canary file if approved, then verify alerting and cleanup.
- Use sanctioned DLP test templates or vendor-supported simulation mode.
- Run tabletop injects for regulated data exposure, customer file exposure, and employee-data exposure.

Blocked simulation methods:

- Real sensitive, regulated, customer, payroll, employee, or privileged data movement.
- Covert exfiltration.
- Unapproved public links.
- External sharing to unmanaged personal accounts unless explicitly approved and controlled.

Simulation metrics:

- DLP alert time.
- Whether destination and data owner are visible.
- Whether event is blocked or only alerted.
- Time to remove access.
- Whether legal/privacy workflow is triggered correctly.

## Cross-Procedure Simulation Cadence

Run simulations as an escalating program:

| Week | Simulation focus | Goal |
| --- | --- | --- |
| 1 | Internal pilot with security and IT | Verify instrumentation and case workflow |
| 2 | BEC and external fraud | Measure reporting, email controls, workflow challenge |
| 3 | Insider and DLP canaries | Measure auditability and data-owner response |
| 4 | Malware execution tabletop plus vendor-safe endpoint test | Measure endpoint and containment readiness |
| 5 | Internal fraud shadow workflow | Measure dual control and approval resilience |
| 6 | Retest top failed controls | Prove remediation changed outcomes |

## Required Reports

Each procedure run should produce:

- Threat Hound case summary.
- Timeline from first signal to final disposition.
- Evidence register with confidence grade.
- Affected user/system/data/workflow scope.
- Control effectiveness score.
- Detection and response gaps.
- Action proposals with owner, risk, approval requirement, and validation step.
- Simulation lessons learned, if the case was a test.

## Minimum Success Criteria

The Organization should be able to answer these questions after each procedure:

- What happened or what was simulated?
- Who or what was in scope?
- Which controls prevented impact?
- Which controls detected but did not prevent?
- Which controls failed silently?
- Was there enough evidence to investigate?
- Who owned containment?
- What business process was at risk?
- What should be funded or fixed first?
- How will we retest?
