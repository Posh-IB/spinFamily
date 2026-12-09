# SF-FPE-002 — Response to Gideon's corrective order

**Reviewed candidate:** `99fa6fd` · **Corrected candidate (code):** `3a04ff3fded2a81f52ffeb1e03db2989caabe8b2` · **PR:** #34 (draft, unmerged)
**Preview deploy of corrected code:** `6b19be053392696caa840f64` (context `deploy-preview`, DB branch `feature/sf-fpe-001-friction-first`)
**Production:** unchanged — `main` = `ac0ea2e`, production deploy `6b08455d401e504a430bc5ed`.

All evidence is synthetic: local disposable PostgreSQL 16, mocked Identity in the browser, and synthetic subjects (`qa_a`, `qa_b`, `qa_parent`). **No hosted identity was created, changed or deleted, and no hosted write was made.** Nothing here is parent validation.

## Method

For each confirmed defect, a regression test was written **before** the fix and run against `99fa6fd`. The failing output is kept in `sf-fpe-002/repro-*-before.txt`; the same tests after the fix are in `repro-*-after.txt`.

| Reproduction | Before (`99fa6fd`) | After (`3a04ff3`) |
|---|---|---|
| `tests/gdr-engine.test.cjs` (GDR-002/003/006, time of day) | 3 pass / **8 fail** | 11 / 11 pass |
| `tests/gdr-revisions-postgres.test.cjs` (GDR-005) | **fail** — `acceptedPlans` 3 for one logical plan | pass |
| `tests/gdr-consent-postgres.test.cjs` (GDR-004) | **fail** — no activation gate; no-household opt-in silently "off" | pass |
| `tests/browser-account-isolation.cjs` (GDR-001) | **fail** — after logout: kept plan, 3 plan cards, open swap panel, Plan B preview and status all still shown | pass at 320/390/768/1440 |

## Corrective requirement trace

| ID | Root cause (confirmed) | Correction | Files | Tests | Status |
|---|---|---|---|---|---|
| **GDR-001** Account isolation | Planner state in `index.html` (kept plan, results, swap undo, Plan B/reschedule previews, status) was never cleared at account boundaries; the async save continuation had no account guard. History calls were already guarded in `plus-client`. | `plus-client` emits a single `spinfamily:account` boundary (refresh with a new subject, logout, delete, uncertain session, provider unavailable). `resetPlannerState()` clears every planner surface. `plannerGen` drops any save, Plan B or reschedule continuation that started before the boundary. The guest's unsaved kept plan is also cleared when someone signs in (a deliberate safe default on shared devices). | `src/plus-client.js`, `index.html` | `browser-account-isolation` (A → logout → guest → B; A's save and consent responses held and released after logout) | **PASS** |
| **GDR-002** Constraint continuity | `normalize()` only understood raw input (`budget:'free'`/`budgetMaxCents`). Re-normalizing canonical constraints (`budget:{mode,maxCents}`) silently reset the budget to flexible, inside `replacementOptions`, `planB` and `fromSaved`. | `normalize` is idempotent, accepting canonical budget objects (tested: `normalize(normalize(x)) ≡ normalize(x)`). `applyReplacement` re-validates eligibility, duplicates, duration and bedtime, and throws `constraint_violation`. `planB` starts from the canonical prior constraints and only applies the parent's changes. Guided hard constraints (`energy`, `setting`, `budgetMaxCents`) are persisted in v2 plans and restored on reload. | `src/family-fit.js`, `lib/plan-history.cjs` | `gdr-engine` (Free only, budget maximum, energy, setting, age, duration, replacement, undo, Plan B); `plan-history-v2`; `browser-gdr-lifecycle` (constraints survive save → reload → Plan B) | **PASS** — no silent relaxation remains; relaxation is only ever suggested |
| **GDR-003** Complete-plan feasibility | `feasibleAnchors` treated "category has one eligible activity" as feasible, and `buildPlan` silently dropped the landed category for Guided plans. | A category is offered only if `search()` can assemble a complete plan containing it, in **every** mode, before the wheel animates. The silent anchor drop is removed. When no category works, the wheel doesn't animate and the parent sees the reason plus one suggested change. Category variety is now a hard rule only for Quick Spin; in Guided it is a ranking preference. (The old rule made "leave the house · 2 h" impossible, and the old test had approved that impossible category.) | `src/family-fit.js`, `index.html` | `gdr-engine` (synthetic catalog where Out & About has an eligible item but no complete plan); every offered anchor builds | **PASS**; 2.4 s spin unchanged (measured ~2.88 s click → plan, as at baseline) |
| **GDR-004** Consent lifecycle | Client consent change and event flush had no account-generation checks. Opt-out failure was indistinguishable from success. No-household opt-in returned a silent `{enabled:false}`. Deploying the code enabled the feature. | **Activation:** `SPINFAMILY_PRODUCT_ANALYTICS=enabled` is required. Without it, consent reports `available:false` (the client hides the preference) and opt-in/events return 503 `analytics_not_activated`. **Server:** opt-out returns `revoked:true, deletedEvents:n`; opt-in without a household returns 409 `household_required`; opt-out without a household is confirmed with 0 deleted. **Client:** generation checks on every async path; local sending stops immediately on opt-out; an unconfirmed revocation is shown as such, with a retry button. Default remains off. | `lib/product-events.cjs`, `product-consent.mjs`, `product-events.mjs`, `src/product-analytics.js` | `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle` (opt-in → ingest → failed revoke, nothing sent → retry → confirmed deletion → not activated hides), `browser-account-isolation` (A's delayed consent ignored for B) | **PASS**. The environment variable is **not set** on any context, so the preview and production collect nothing. |
| **GDR-005** Revision integrity | Revisions were rows with no logical identity, so metrics counted revisions, and deleting one revision left `superseded_by` pointing at a missing row. | Additive migration `20261209150000_plan_lineage` adds `plan_lineage_id` and `revision_number`. `NULL` means the row is its own lineage, so no rows are rewritten. Metrics count `DISTINCT` lineages. **Delete removes the whole logical plan (all revisions), scoped to the household**, so no references are left dangling; the UI labels this "Delete plan (all versions)". Retries of a committed revision (lost response) stay idempotent; stale writes still return 409; another household still gets 404; legacy v1 rows can be revised. | migration, `household-plans.mjs`, `lib/plan-history.cjs`, `index.html` | `gdr-revisions-postgres` (3 revisions = 1 plan, retry, completion, delete, no dangling, isolation, v1), `plan-revisions-postgres` (concurrency) | **PASS** |
| **GDR-006** Scheduling continuity | `planB` always started "now"; `startAt` was only sent on reschedule; a reload lost the scheduled time. | `planB` keeps the scheduled start (or "now" if the plan has already begun). `savePayload` always persists `startAt`. `fromSaved({keepSchedule})` restores it. After reload, the latest upcoming saved revision returns to "Your plan for …". The date changes only through **Change time**. | `src/family-fit.js`, `index.html` | `gdr-engine` (schedule kept, midnight, DST), `browser-gdr-lifecycle` (reschedule → Plan B → save → reload, all 4 widths) | **PASS** |
| **UX-1** Adjust plan discoverability | The panel sat below SPIN, off the first screen. | An "Adjust plan" chip beside the title opens the panel and turns into "Adjusted" while it's in use. SPIN and the chip are both on the first screen at 320/390/768/1440 (asserted in the browser). | `index.html` | `browser-gdr-lifecycle` geometry; capture metrics | **PASS** — SPIN top 677 px at 390 (was 691) |
| **UX-2** Category vs setting | Card meta mixed the wheel category ("At Home") with location ("at home"). | Cards and Activities show **Category: …** and **Where: at home / leave the house** on separate labelled lines; Guide explains the difference; the Where options read "Stay home / Leave the house". | `index.html` | `browser-friction-first` asserts both labels | **PASS** |
| **UX-3** Time-of-day fit | Activity time windows weren't considered. | Soft typical-hours signal for 6 activities (park, bike, walk, garden, stargazing, bedtime). It is never shown as opening hours; late Out & About cautions remain. | `src/family-fit.js` | `gdr-engine` (no park/bike after 9 PM; no stargazing at 10 AM when alternatives exist) | **PASS** |
| **UX-4** Two undersized targets | The account-bar "Sign in" / "Create free account" buttons were 33–36 px tall. | 44 px minimum height. | `index.html` | tap-target scan: 0 undersized at 320/390/1440 | **PASS** |

## Assurance requirements

| # | Requirement | Result |
|---|---|---|
| 1 | Failing reproductions before fixes | Done (table above; outputs committed) |
| 2 | All tests on disposable PostgreSQL | **121 / 121** pass, 0 skipped (`sf-fpe-002/unit-with-postgres.txt`). Without a database: 114 pass, 7 skipped |
| 3 | Browser regressions at 320/390/768/1440 | **10 / 10 suites pass** at all four widths (`sf-fpe-002/browser-matrix.txt`). Existing suites take an optional `QA_WIDTHS`; their defaults are unchanged |
| 4 | Delayed async operations and account isolation | `browser-account-isolation` (held save and consent responses), `browser-gdr-lifecycle` |
| 5 | Preview metadata and migration receipts | See below |
| 6 | Isolation verified before any hosted write | Verified (SSO, separate DB branch, secret scan). **No hosted writes were made.** |
| 7 | Hosted identities | **None created, changed or deleted** (not authorized). Hosted authenticated testing remains an open gate. |
| 8 | Blocked work recorded | Hosted authenticated QA — see RELEASE_CANDIDATE |
| 9 | Free/Plus and $7/$75 | Unchanged; pricing and billing-policy tests pass |
| 10 | No live Stripe | None |

## Deploy and migration receipts (read from the Netlify API)

| Deploy | Commit | Context | DB branch | Migrations applied by Netlify | Secret scan |
|---|---|---|---|---|---|
| `6b18fda8860c6294e60a9065` | `8e20c89` | deploy-preview #34 | `feature/sf-fpe-001-friction-first` | `20261209080000_product_intelligence`, `20261209090000_plan_revisions` | 0 matches |
| `6b19be053392696caa840f64` | `3a04ff3` | deploy-preview #34 | `feature/sf-fpe-001-friction-first` | `20261209150000_plan_lineage` | 0 matches (162 files) |
| `6b08455d401e504a430bc5ed` | `ac0ea2e` | **production** (unchanged) | `production` | none pending | — |

The preview database branch has no data written by me. Analytics is inactive there because `SPINFAMILY_PRODUCT_ANALYTICS` is not set.

## Resolved contradiction about migrations

Earlier documents said both that the migrations were "not applied anywhere" and that the preview "applied them". The accurate statement is:

> **Candidate migrations are applied automatically by Netlify, only to the isolated preview database branch `feature/sf-fpe-001-friction-first`, on each PR #34 deploy (receipts above). They were also executed locally against disposable PostgreSQL. They have never been applied to the `production` branch.** Production application happens only if the PR is merged, which is not authorized.

`RELEASE_CANDIDATE.md`, `VALIDATION.md` and the PR description now all use this wording.
