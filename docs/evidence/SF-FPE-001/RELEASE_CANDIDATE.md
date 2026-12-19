# SF-FPE-001 — Release candidate (revised after SF-FPE-003)

**Disposition: QUALIFICATION PARTIAL (SF-FPE-RQ-001) — local qualification PASS at `c570959` (SF-RQ04-01, SF-RQ-EC-01 and SF-RQ-EC-02 closed; Free-only release); 108 blocked hosted cases dispositioned in `QA_DISPOSITION_2026-12-18.md`; hosted RQ-02…RQ-05 handed off to the founder / Gideon (`HOSTED_RELEASE_QUALIFICATION.md`). Draft; merge and production are not authorized.**
GDR-001…009 and UX-1…4 are implemented and pass locally and in CI (see `SF-FPE-003_RESPONSE.md`). One gate stays open because it was not authorized here: **hosted authenticated testing** with approved synthetic identities. This is not production-ready and has not been validated by parents.

| | |
|---|---|
| Base | `main` @ `ac0ea2e4be44041c40613f6b67b51bf0aa2d5744` (= production deploy `6b08455d…`, unchanged) |
| Branch / PR | `feature/sf-fpe-001-friction-first` · draft PR #34 |
| SF-FPE-001 commits | `39fec77` engine + schema v2 · `403e889` analytics recovery · `36cbf8c` app UI · `8e20c89`, `99fa6fd` docs |
| SF-FPE-002 commits | `92bf9b4` planner (GDR-002/003/006) · `3ede17d` server (GDR-004/005) · `3a04ff3` app (GDR-001/004/006, UX) · `0e7740c` docs |
| SF-FPE-003 commits | `d049356` budget total cap, GDR-009 server, rollback test · `eb11329` app (GDR-007/008/009) · `5ec6da5` docs |
| SF-FPE-RQ-001 commits | `44872e8` RQ-04 one save at a time · `303343b` RQ-06 database revision guards · `e01352b` SF-RQ04-01 Retry stays bound to the unconfirmed save · docs (PR head) |
| Preview | `https://deploy-preview-34--spinfamily-app.netlify.app` — SSO-protected, own DB branch, secret scan clean. Current deploy `6b1cc12c3c53cacec8ab90ee` = code `eb11329` (no migrations pending). Earlier: `6b19be05…` = `3a04ff3`, `6b18fda8…` = `8e20c89`. No hosted test, sign-up or write was performed. |
| CI on `eb11329` | static-and-timing ✔ · boundary-tests ✔ · database-migration-tests ✔ (incl. rollback vs `ac0ea2e`) · browser ✔ |

## Migrations

**Candidate migrations are applied automatically by Netlify, only to the isolated preview database branch `feature/sf-fpe-001-friction-first`, on each PR #34 deploy. They were also executed locally against disposable PostgreSQL. They have never been applied to the `production` branch.** Receipts are in `GIDEON_REVIEW_RESPONSE.md`.

| File | Purpose | Rewrites existing data? |
|---|---|---|
| `20261209080000_product_intelligence.sql` | Opt-in event table + `households.analytics_opt_in` (default false) | No |
| `20261209090000_plan_revisions.sql` | `saved_plans.superseded_by` | No |
| `20261209150000_plan_lineage.sql` | `plan_lineage_id`, `revision_number` (NULL = own lineage) | No |
| `20261212010000_revision_guards.sql` | CHECK: replaced versions can't be completed; delete trigger removes the whole plan | No |

All four are additive and re-runnable (`IF NOT EXISTS`, tested).

## What changed in SF-FPE-002 (summary)

- **Accounts never bleed into each other:** logout, a new account, deletion or an uncertain session clears every planner surface, and late responses are ignored.
- **Constraints hold:** Free only, budget maximum, energy, home/away and duration survive swaps, undo, Plan B, save and reload.
- **The wheel only lands where a full plan exists.** No wasted spins, and the 2.4 s spin is unchanged.
- **Consent:** off by default **and** off for the whole deployment until `SPINFAMILY_PRODUCT_ANALYTICS=enabled`. An opt-out is reported as done only once the server confirms it.
- **One plan stays one plan:** revisions count once, delete removes all versions, and retries are safe.
- **Scheduled times stick** through Plan B, saves and reloads. Only Change time moves them.
- **UX:** "Adjust plan" on the first screen, Category vs Where labelled separately, time-of-day-appropriate suggestions, all tap targets ≥ 44 px.

## Rollback plan

Rollback compatibility is **tested**: production code `ac0ea2e` runs against the candidate schema with v1 + v2 rows, and the candidate reads old-code rows on roll-forward (`tests/rollback-compat-postgres.test.cjs`, in CI). Known degradation while rolled back: old code ignores `superseded_by`, so a replaced revision could be marked complete.


- **Code:** revert the PR merge commit. The app tolerates the extra columns and table.
- **Data (only if needed):** drop `plan_lineage_id`, `revision_number`, `superseded_by` and their constraints/index, `product_events`, and `households.analytics_opt_in`. Only data in these new columns and table is lost; pre-existing data is untouched.
- **Analytics:** unset `SPINFAMILY_PRODUCT_ANALYTICS` to stop all collection immediately. Opt-out and deletion keep working while it's unset (GDR-009).

## Remaining gates (in order)

1. **Gideon final assurance review** of `eb11329` and later.
2. **Hosted authenticated QA on the preview** — needs your explicit authorization for named synthetic identities (Identity is shared site-wide). Script: run the `browser-account-isolation` and `browser-gdr-lifecycle` journeys by hand on the preview.
3. **Founder decisions**
   - Set `SPINFAMILY_PRODUCT_ANALYTICS=enabled` in production? It stays unset until decided.
   - Age/accessibility preferences (data governance).
   - Catalog prices before offering a budget maximum.
   - Collaboration beyond copy/export.
4. Merge, which is a separate authorization. Netlify takes an on-publish DB snapshot before the production migrations run.
5. Parent pilot under `PARENT_TEST_PROTOCOL.md` — draft only, not run.

## Known limitations

- Hosted Identity, preview DB writes and real email flows were not exercised.
- Browser tests use system Chrome 158 with fallback fonts (fonts are blocked in this sandbox).
- Typical-hours windows are conservative heuristics, not venue or weather data.
