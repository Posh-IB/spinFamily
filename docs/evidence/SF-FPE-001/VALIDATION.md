# SF-FPE-001 — Validation

> **Updated for SF-FPE-003 (code `eb11329`).** Current totals: **125/125** unit + DB tests on disposable PostgreSQL (including rollback compatibility against `ac0ea2e`), and **11/11 browser suites at 320/390/768/1440**. SF-FPE-003 details: `SF-FPE-003_RESPONSE.md`. GDR reproductions and their outcomes are in `GIDEON_REVIEW_RESPONSE.md` and `sf-fpe-002/`. The sections below record the original SF-FPE-001 run (`99fa6fd`) except where marked.

Everything here is **local and synthetic**: guest state, mocked household fixtures, and a disposable PostgreSQL 16 cluster on 127.0.0.1. No hosted environment, real account, real parent data, email, Stripe call or production database was used. **Hosted authenticated validation: NOT RUN.**

## SF-FPE-002 additions

| Suite | Result |
|---|---|
| `gdr-engine` | 11/11 (was 3/11 before the fixes) |
| `gdr-revisions-postgres`, `gdr-consent-postgres` | pass (both failed before) |
| `plan-history-v2` | +1 test (persisted constraints) |
| `browser-account-isolation` | pass at 320/390/768/1440 (failed before) |
| `browser-gdr-lifecycle` | pass at 320/390/768/1440 |
| Existing browser suites at 320/390/768/1440 via `QA_WIDTHS` | all pass |
| Undersized visible tap targets | 0 (was 2) |

Existing tests that changed in SF-FPE-002 (none disabled):
- `plan-revisions-postgres`: `acceptedPlans` now expects 2 (legacy + one logical plan); the old 3 was the GDR-005 defect.
- `product-events-postgres`: sets the activation flag and expects the new `available` / `revoked` / `deletedEvents` fields.
- `family-fit` / `browser-friction-first`: the save payload now includes `startAt` (GDR-006); cards assert the separate Category / Where labels.

## Automated results (candidate)

| Command | Exit | Result |
|---|---|---|
| `npm test` with `DATABASE_TEST_URL` set to a fresh disposable DB | 0 | **107 / 107 pass**, 0 skipped (baseline: 66) |
| `npm test` without a DB (as CI's unit job runs it) | 0 | DB-dependent tests skip, as at baseline |
| `npm run build` | 0 | engine inlined into `dist/index.html` |
| `node --check` on every `netlify/functions/*.mjs` | 0 | — |
| `tests/browser-account-nav.cjs` | 0 | 390, 1440 |
| `tests/browser-activity-art.cjs` | 0 | 390, 1440 |
| `tests/browser-history.cjs` | 0 | 390, 1440 |
| `tests/browser-logout-state.cjs` | 0 | 390, 1440 |
| `tests/browser-participant-wheel.cjs` | 0 | 390, 768, 1440 |
| `tests/browser-release-integration.cjs` | 0 | 390, 1440 (its own note: hosted not run) |
| `tests/browser-tomorrow.cjs` | 0 | 390, 1440 |
| **new** `tests/browser-friction-first.cjs` | 0 | guest 320/390/768/1440; mocked household 390/1440; motion-on spin ≥ 2.3 s |

New test files: `family-fit` (25), `plan-history-v2` (6), `plan-revisions-postgres` (1, real DB), `product-events` (+1), `product-events-postgres` (1, real DB), `catalog-consistency` (3), `browser-friction-first`.

### Existing tests that changed (none were disabled)

- `spin-current-time.test.cjs`: two tests read planner source from the inline script. The planner moved to `src/family-fit.js`, so the same assertions (exact 120 min, landed category included, bedtime last, all 4 categories × 5 spins) now run against the engine. A variety-across-spins assertion was added.
- `browser-logout-state.cjs`: its fixture serves raw files, so it now also serves `assets/family-fit.js`.
- `product-events.test.cjs` (ported from PR #22): the expected parse output includes the two new nullable fields.

## Synthetic friction comparison (same machine, same fixture, guest)

| Measure | Baseline | Candidate |
|---|---|---|
| SPIN TONIGHT top at 390 px | 1086 px (below first screen) | 691 px (visible); 677 px after SF-FPE-002, with Adjust plan also on the first screen |
| Visible without scrolling at 320 / 390 / 768 / 1440 | no / no / no / yes | yes / yes / yes / yes |
| Words before SPIN at 390 | 78 | 49 |
| Deliberate actions to first plan | 1 | 1 |
| Spin → plan with motion on | ~2.85 s | ~2.85 s (spin not shortened) |
| Horizontal overflow (all widths) | none | none |
| Load / DOMContentLoaded at 390, local, median of 5 | 61 / 48 ms | 72 / 55 ms |
| `index.html` gzip | 18.7 KB | 30.6 KB (engine + new controls inlined) |
| `plus-client.js` gzip | 11.8 KB | 13.0 KB (analytics module) |

### Task script (deliberate actions, synthetic)

| Task | Baseline | Candidate |
|---|---|---|
| 30 minutes, $0 | no path (2 h only) | open Adjust plan, 2 selects, spin = 4 |
| 2 hours, low energy | no control; 0 of 100 sampled quick plans were all low-energy | 2 actions + spin |
| One activity unsuitable | respin all (others lost) | Change this activity + pick = 2 (others kept) |
| Time suddenly changes | no path | Plan B: open, choose, preview, confirm = 4 |
| Repeat a favourite | no path | Do again + Keep = 2 |
| Guest explores, then signs up | unchanged — no account prompt before the first plan | unchanged |

**Constraint violations:** of 100 baseline Quick Spin plans (4 categories × 25), 84 include an activity that isn't known to be free, 80 include an Out & About activity, and 100 include an activity above low energy. Across 75 Guided plans under those constraints: 0 violations. This measures engine correctness, not parent relief or market demand.

## Security / privacy / authorization

- **Identity and household:** unchanged pattern. Household comes from the verified Identity user on the server; revision targets are looked up `WHERE household_id = $own`; another household gets 404 (tested).
- **Stale writes:** `SELECT … FOR UPDATE` on the prior plan; superseded or completed plans return 409; two concurrent Plan B confirmations → exactly one 200 and one `stale_revision` (tested on real PostgreSQL).
- **Payload:** v2 body is an allowlist (`id, timezone, activities, anchorCategory, mode, windowMinutes, revisionOf, startAt`). Activities are `name, category, durationMinutes` only, pass moderation, no duplicates, body ≤ 6 KB. No member names, ages or locations are accepted.
- **Output escaping:** plan cards and swap options use `escapeHtml`; history and statuses use `textContent`; ICS escapes `\ ; ,` and control characters, folds at 75 octets, and has no ATTENDEE/ORGANIZER.
- **Share:** user-initiated copy/download only; nothing is sent; no links, IDs or tokens.
- **Analytics:** off by default; server checks opt-in, allowlist, bounds and idempotency; rate limit 750/day; opt-out purges; cascades on deletion; 30-day retention job. Guests send nothing (browser-asserted). No third-party scripts were added.
- **Account deletion:** a cascade from `account_profiles` removes plan revisions and product events (tested).
- **Secrets:** none added. The diff contains no keys, tokens, emails or real names (the default demo names Mom/Dad/Emma/Lucas pre-date this work).

## Database

- `20261209080000_product_intelligence.sql` and `20261209090000_plan_revisions.sql` are additive (`IF NOT EXISTS`) and re-runnable (tested). Existing rows are untouched, and legacy v1 rows read alongside v2 (tested).
- **Rollback:** the app ignores the new column and table if the code is reverted. To roll back the schema, drop `saved_plans.superseded_by`, the `saved_plans_superseded_not_self` constraint, `product_events` and `households.analytics_opt_in` (destructive to those new data only). Netlify takes an on-publish DB snapshot for production deploys.
- **Corrected statement (SF-FPE-002):** candidate migrations are applied automatically by Netlify, only to the isolated preview database branch `feature/sf-fpe-001-friction-first`, on each PR #34 deploy (receipts in `GIDEON_REVIEW_RESPONSE.md`). They were executed locally against disposable PostgreSQL and have never been applied to the `production` branch. No data was written to the preview database by this work.

## Billing

$7/$75 remain in source and pass the pricing test. No Stripe code, config, keys or webhook changed. Free create/keep/complete/history paths need no checkout (the mocked-household browser test runs with no billing). Live billing was **not** verified.

## Limitations

- No hosted authenticated run: real Identity and preview DB writes were not exercised (creating hosted identities was not authorized). The preview deploy metadata and migration receipts were verified read-only.
- ~~Consent toggle UI exercised only when unavailable~~ — resolved in SF-FPE-002: `browser-gdr-lifecycle` covers opt-in, ingestion, failed and confirmed revocation, retry, and the not-activated state.
- System Chrome 158 was used instead of Playwright's bundled Chromium, and the font fallback was used (fonts blocked).
- No parent took part. No efficacy, relief, retention or conversion claim is made.
