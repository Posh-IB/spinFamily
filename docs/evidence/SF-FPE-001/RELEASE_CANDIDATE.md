# SF-FPE-001 — Release candidate (revised after SF-FPE-002)

**Disposition: CORRECTED — RETURNED TO GIDEON FOR INDEPENDENT REVIEW. Merge and production are not authorized.**
All six GDR corrections and the four UX corrections are implemented and pass locally and in CI. One gate stays open because it was not authorized here: **hosted authenticated testing** with approved synthetic identities. This is not production-ready and has not been validated by parents.

| | |
|---|---|
| Base | `main` @ `ac0ea2e4be44041c40613f6b67b51bf0aa2d5744` (= production deploy `6b08455d…`, unchanged) |
| Branch / PR | `feature/sf-fpe-001-friction-first` · draft PR #34 |
| SF-FPE-001 commits | `39fec77` engine + schema v2 · `403e889` analytics recovery · `36cbf8c` app UI · `8e20c89`, `99fa6fd` docs |
| SF-FPE-002 commits | `92bf9b4` planner (GDR-002/003/006) · `3ede17d` server (GDR-004/005) · `3a04ff3` app (GDR-001/004/006, UX) · docs (PR head) |
| Preview | `https://deploy-preview-34--spinfamily-app.netlify.app` — SSO-protected, own DB branch, secret scan clean. Deploy `6b19be053392696caa840f64` = code `3a04ff3`. No hosted test, sign-up or write was performed. |
| CI on `3a04ff3` | static-and-timing ✔ · boundary-tests ✔ · database-migration-tests ✔ · browser ✔ |

## Migrations

**Candidate migrations are applied automatically by Netlify, only to the isolated preview database branch `feature/sf-fpe-001-friction-first`, on each PR #34 deploy. They were also executed locally against disposable PostgreSQL. They have never been applied to the `production` branch.** Receipts are in `GIDEON_REVIEW_RESPONSE.md`.

| File | Purpose | Rewrites existing data? |
|---|---|---|
| `20261209080000_product_intelligence.sql` | Opt-in event table + `households.analytics_opt_in` (default false) | No |
| `20261209090000_plan_revisions.sql` | `saved_plans.superseded_by` | No |
| `20261209150000_plan_lineage.sql` | `plan_lineage_id`, `revision_number` (NULL = own lineage) | No |

All three are additive and re-runnable (`IF NOT EXISTS`, tested).

## What changed in SF-FPE-002 (summary)

- **Accounts never bleed into each other:** logout, a new account, deletion or an uncertain session clears every planner surface, and late responses are ignored.
- **Constraints hold:** Free only, budget maximum, energy, home/away and duration survive swaps, undo, Plan B, save and reload.
- **The wheel only lands where a full plan exists.** No wasted spins, and the 2.4 s spin is unchanged.
- **Consent:** off by default **and** off for the whole deployment until `SPINFAMILY_PRODUCT_ANALYTICS=enabled`. An opt-out is reported as done only once the server confirms it.
- **One plan stays one plan:** revisions count once, delete removes all versions, and retries are safe.
- **Scheduled times stick** through Plan B, saves and reloads. Only Change time moves them.
- **UX:** "Adjust plan" on the first screen, Category vs Where labelled separately, time-of-day-appropriate suggestions, all tap targets ≥ 44 px.

## Rollback plan

- **Code:** revert the PR merge commit. The app tolerates the extra columns and table.
- **Data (only if needed):** drop `plan_lineage_id`, `revision_number`, `superseded_by` and their constraints/index, `product_events`, and `households.analytics_opt_in`. Only data in these new columns and table is lost; pre-existing data is untouched.
- **Analytics:** unset `SPINFAMILY_PRODUCT_ANALYTICS` to stop all collection immediately. Each parent's opt-out still purges their household's events.

## Remaining gates (in order)

1. **Gideon independent review** of `3a04ff3` and later.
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
