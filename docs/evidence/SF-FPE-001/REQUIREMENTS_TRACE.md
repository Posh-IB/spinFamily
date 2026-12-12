# SF-FPE-001 — Requirements trace

> SF-FPE-003 items GDR-007…009, budget-total cap, Plan B-after-start behaviour and rollback compatibility are traced in `SF-FPE-003_RESPONSE.md` (all PASS). SF-FPE-002 corrective items GDR-001…006 and UX-1…4 are traced in `GIDEON_REVIEW_RESPONSE.md` (all PASS locally; hosted authenticated QA open). Corrections touch FPE-002 (isolation), FPE-005 (consent lifecycle, activation flag), FPE-008/010 (constraint continuity, complete-plan feasibility), FPE-011/013/014 (lineage, schedule continuity) and FPE-004 (tap targets).

Status: **PASS** = implemented and tested here · **PARTIAL** = safe slice implemented, remainder documented · **DEFERRED** = intentionally not built · **NOT RUN** = needs an environment not available here.
Commits: `39fec77` engine + plan schema v2 · `403e889` analytics · `36cbf8c` app UI · docs commit (PR head).

| Req | Summary | Changed files | Tests | Status |
|---|---|---|---|---|
| FPE-001 | Wheel first, one action to spin, no barrier | `index.html` | capture metrics; `browser-friction-first`; `browser-participant-wheel` | PASS |
| FPE-002 | Account simplification; PR #30 behaviour kept | `index.html` (CSS only for the bar) | `browser-account-nav`, `browser-logout-state` | PASS (behaviour unchanged; compacted on phones) |
| FPE-003 | Navigation/content; action language | `index.html` (Guide, More, results, history) | `participant-session`, `catalog-consistency` (no "caregiver") | PASS |
| FPE-004 | Visual usability, a11y, no overflow | `index.html` | browser 320/390/768/1440; overflow and focus assertions | PASS — 0 targets under 44 px after SF-FPE-002 UX-4; reduced motion kept |
| FPE-005 | Consented product intelligence | `lib/product-events.cjs`, 3 functions, migration, `src/product-analytics.js`, `src/plus-client.js` | `product-events.test`, `product-events-postgres.test`, guest no-send browser check | PASS (server); client consent toggle tested only on the "service unavailable" path; activation is a founder decision |
| FPE-006 | Quick Spin, no new questions, assumptions shown | `src/family-fit.js`, `index.html` | `family-fit` (exact 120, contiguous, bedtime last, overnight) | PASS |
| FPE-007 | Guided Plan, optional controls | `index.html` | browser guided; engine constraint tests | PASS (age/accessibility UI deferred, FR-14) |
| FPE-008 | Feasibility engine: filter → rank → assemble; unknown ≠ verified; one relaxation | `src/family-fit.js` | 25 engine tests incl. empty catalog, invalid inputs, no-plan | PASS |
| FPE-009 | One actionable plan, why, cost/setting/prep, explicit keep | `index.html` | browser | PASS |
| FPE-010 | Change only the unsuitable activity | `src/family-fit.js`, `index.html` | engine replacement tests; browser swap/undo | PASS |
| FPE-011 | Revisions, stale-write protection, undo | `lib/plan-history.cjs`, `household-plans.mjs`, migration `20261209090000` | `plan-history-v2`, `plan-revisions-postgres` (concurrency, completed, cross-household, cascade) | PASS — pre-keep swaps are client-side with undo; saved-plan changes are server revisions |
| FPE-012 | Share/copy/export without leakage | `src/family-fit.js`, `index.html` | ICS escaping/folding/no-attendee tests; browser share | PASS — server invites, voting, public links **DEFERRED** (no authorized mechanism) |
| FPE-013 | Plan B, original kept until confirm | engine, UI, server revisions | engine, Postgres, browser (guest + mocked household + stale) | PASS |
| FPE-014 | Reschedule with time zone, DST, past, stale | engine, UI, `startAt` in v2 | engine reschedule + DST tests; browser | PASS — reminders **DEFERRED** (not authorized) |
| FPE-015 | Memory from own history | engine `recentNames`/`fromSaved`, UI | engine memory tests; browser do-again / try different | PARTIAL — read-only history improvements only; no new durable preference store (by design, per exit rule) |
| FPE-016 | Parent control, inspectable rationale | UI copy ("a plan your family completed before", "leaves out your recently completed activities") | browser | PASS — no hidden profile is created, so there is nothing new to reset beyond existing record deletion |
| M7 security | Server-owned identity, same-origin, bounded bodies, escaping, isolation | functions, engine | Postgres isolation tests; v2 field allowlist; escaping review | PASS (local); hosted NOT RUN |
| M7 database | Additive migrations, legacy data, rollback | 2 migrations | re-runnable migration test; legacy v1 row read with v2 | PASS (local disposable PostgreSQL 16) |
| M7 billing | Free paths without checkout; $7/$75 unchanged | none changed | `spinfamily-plus-pricing-live`, `billing-policy`, `release-lifecycle` | PASS (mocked/sandbox only) |
| M7 ops/marketing | No change to landing/ops | none | n/a — separate site | PASS (not touched) |
