# AGENTS.md

## Operating Model

This repository is maintained using an agent-assisted workflow (Codex + local review).

Agents must:
- Prefer minimal, reversible changes
- Preserve architectural intent unless explicitly instructed
- Avoid introducing drift in infrastructure, interfaces, or contracts
- Treat reliability and security as first-class concerns

---

## Standard Workflow

1. Understand repository structure before making changes
2. Identify:
   - build commands
   - test commands
   - lint/format rules
3. Make the smallest viable change
4. Validate locally:
   - run lint
   - run targeted tests first
5. Expand validation scope if change surface increases

---

## Code Modification Rules

- Do not rewrite large sections without justification
- Do not introduce new dependencies without explicit need
- Maintain backward compatibility unless instructed otherwise
- Preserve public interfaces and contracts

---

## Security Requirements

- Identify and flag:
  - hardcoded secrets
  - unsafe deserialization
  - injection vectors
  - improper auth handling
- Prefer secure defaults over convenience
- When in doubt, annotate risk explicitly

---

## Reliability / SRE Constraints

- Avoid non-idempotent operations in async workflows
- Ensure retries are bounded and observable
- Surface errors with structured logging
- Do not introduce silent failure paths

---

## Infrastructure & Deployment

- Do not modify IaC without considering:
  - blast radius
  - rollback strategy
  - state compatibility
- Prefer declarative changes over imperative fixes

---

## Replit-Originated Code Handling

If code originates from Replit Agent:
- Expect:
  - over-abstraction
  - weak typing
  - poor error handling
- Normalize to:
  - explicit control flow
  - strong typing (where applicable)
  - production-grade logging and validation

---

## Output Expectations

When completing a task, provide:
- What changed
- Why it changed
- Risk considerations
- Validation steps performed