# SF-FPE-001 — RICC reconciliation (sanitized candidate export)

This is an export for Gideon / RICC. **No RICC record was created, changed or promoted.** Product maturity is unchanged: Pilot / In Production. This work is a **candidate** only.

## Identifiers to verify (do not duplicate)

| Reference | Handling |
|---|---|
| AST-0087 / PORT-BASE-025 | Historical asset references for SpinFamily. Map this candidate to the existing asset; do not create a new one. |
| SF-FPE-001 | Execution order; evidence lives in this folder. |
| RL-SKILL-SPINFAMILY-FRICTION-FIRST-001 ↔ SK-F115 | Treat as aliases of one skill (source `SpinFamily/SpinFamily_Friction_First_Product_Evolution_SKILL.md`). Reconcile the version in the master register. Proposed revision status: **Candidate**. |

## Evidence links (in-repo)

`BASELINE.md`, `FRICTION_REGISTER.md` (FR-01…16), `REQUIREMENTS_TRACE.md` (FPE-001…016), `VALIDATION.md`, `RELEASE_CANDIDATE.md`, `PARENT_TEST_PROTOCOL.md` (draft), `screenshots/`, `metrics-*.json`.

## Domain mapping

- **Product & Engineering:** FPE-001…016, engine, schema v2, migrations, tests
- **Research & Intelligence:** friction register, synthetic task script, parent protocol draft (not run)
- **Governance & Compliance:** consent-gated measurement, deletion cascade, no child data, founder decisions §RELEASE_CANDIDATE
- **Growth & Distribution:** none changed; landing and ops site untouched

## Proposed skill revision (Candidate) — friction-first loop

1. **Inputs:** verified base SHA, deploy evidence, existing tests, parent feedback (if governed)
2. **Identify friction:** measure the first-screen action, words before the action, dead ends and constraint violations at 320/390/768/1440
3. **Prioritize:** blocking/major first, aesthetics last
4. **Resolve:** reuse the existing stack; hard constraints exclude; unknown is never verified
5. **Validate:** unit + real DB + browser, plus a synthetic before/after task script
6. **Stop conditions:** production mutation, secret exposure, cross-account exposure, unsafe migration, ambiguous deploy target
7. **Evidence outputs:** the seven documents above

No efficacy claim is made until a governed parent pilot.
