# SF-FPE-001 — RICC reconciliation (sanitized candidate export)

This is an export for Gideon / RICC (updated after SF-FPE-003; code `eb11329`, preview deploy `6b1cc12c…`). **No RICC record was created, changed or promoted.** Product maturity is unchanged: Pilot / In Production. This work is a **candidate** only.

## Identifiers to verify (do not duplicate)

| Reference | Handling |
|---|---|
| AST-0087 / PORT-BASE-025 | Historical asset references for SpinFamily. Map this candidate to the existing asset; do not create a new one. |
| SF-FPE-001 | Execution order; evidence lives in this folder. |
| SF-FPE-RQ-001 | Hosted release qualification. Package: `HOSTED_RELEASE_QUALIFICATION.md`. Local PASS at `303343b` (RQ-04 and RQ-06 fixes); hosted RQ-02…05 handed off to the founder/Gideon; no synthetic identities created by Claude. |
| SF-RQ04-01 / QA disposition (Dec 18) | `e01352b` fixes Retry loss on repeat confirm (failing first, 127/127, 13/13 browser, CI green). 108 blocked hosted cases dispositioned by class; J01 Gate-1: Dec 19 testers use production `ac0ea2e` only. `QA_DISPOSITION_2026-12-18.md`. Founder Dec 18: fix early completion (`8ef8e88`, SF-RQ-EC-01), Free-only (RQ-03.30 waived), preview analytics confirmed. 113 IDs mapped 1:1 in `RQ_CASE_LEDGER_113.md`. SF-RQ-EC-02 (Gideon): Mark complete appears at start without reload, `83a4e4e`; target deploy `6b25f512…` (`c570959`). |
| SF-FPE-003 | Final corrective sprint (Gideon). Response: `SF-FPE-003_RESPONSE.md`. GDR-007/008/009 closed; budget-total cap; rollback compatibility tested in CI. Disposition: corrected, returned for final assurance review. |
| SF-FPE-002 | Corrective order (Gideon). Response: `GIDEON_REVIEW_RESPONSE.md`; reproductions: `sf-fpe-002/`. Disposition: corrected, returned for independent review. |
| RL-SKILL-SPINFAMILY-FRICTION-FIRST-001 ↔ SK-F115 | Treat as aliases of one skill (source `SpinFamily/SpinFamily_Friction_First_Product_Evolution_SKILL.md`). Reconcile the version in the master register. Proposed revision status: **Candidate**. |

## Evidence links (in-repo)

`SF-FPE-003_RESPONSE.md` (GDR-007…009, additional assurance), `GIDEON_REVIEW_RESPONSE.md` (GDR-001…006, UX-1…4, deploy and migration receipts), `SK-F115_PROPOSED_REVISION.md`, `BASELINE.md`, `FRICTION_REGISTER.md` (FR-01…16), `REQUIREMENTS_TRACE.md` (FPE-001…016), `VALIDATION.md`, `RELEASE_CANDIDATE.md`, `PARENT_TEST_PROTOCOL.md` (draft), `screenshots/`, `metrics-*.json`.

## Domain mapping

- **Product & Engineering:** FPE-001…016, engine, schema v2, migrations, tests
- **Research & Intelligence:** friction register, synthetic task script, parent protocol draft (not run)
- **Governance & Compliance:** consent-gated measurement plus an environment activation flag (`SPINFAMILY_PRODUCT_ANALYTICS`, unset), confirmed revocation, deletion cascade, account isolation, no child data, founder decisions §RELEASE_CANDIDATE
- **Growth & Distribution:** none changed; landing and ops site untouched

## Proposed skill revision (Candidate) — friction-first loop

Superseded by `SK-F115_PROPOSED_REVISION.md` (v0.2 candidate). The summary below is kept for history.

1. **Inputs:** verified base SHA, deploy evidence, existing tests, parent feedback (if governed)
2. **Identify friction:** measure the first-screen action, words before the action, dead ends and constraint violations at 320/390/768/1440
3. **Prioritize:** blocking/major first, aesthetics last
4. **Resolve:** reuse the existing stack; hard constraints exclude; unknown is never verified
5. **Validate:** unit + real DB + browser, plus a synthetic before/after task script
6. **Stop conditions:** production mutation, secret exposure, cross-account exposure, unsafe migration, ambiguous deploy target
7. **Evidence outputs:** the seven documents above

No efficacy claim is made until a governed parent pilot.
