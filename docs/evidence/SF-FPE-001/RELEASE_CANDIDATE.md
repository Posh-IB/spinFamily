# SF-FPE-001 — Release candidate

**Status: PARTIAL — READY FOR REVIEW as a draft. Not production-ready.** Every local gate passed. The hosted-preview gates were not run, and two founder decisions are open (below).

| | |
|---|---|
| Base | `main` @ `ac0ea2e4be44041c40613f6b67b51bf0aa2d5744` (= production deploy) |
| Branch | `feature/sf-fpe-001-friction-first` |
| Commits | `39fec77` engine + plan schema v2 · `403e889` analytics recovery · `36cbf8c` app UI · docs (PR head) |
| Draft PR | opened against `main` as a draft — see PR link in the completion report |
| Preview | `https://deploy-preview-34--spinfamily-app.netlify.app` (deploy `6b18fda8…`, context `deploy-preview`). **Isolation verified from the deploy record:** non-production deploys require Netlify SSO team login; `database_branch_id = feature/sf-fpe-001-friction-first` (not `production`); both candidate migrations were applied **only to that preview branch**; secret scan found 0 matches. Netlify runs scheduled functions only on published production deploys, so the retention job does not run from the preview. No test, sign-up or write was performed on the preview (Identity is shared site-wide). |

## What a parent gets

1. **SPIN TONIGHT on the first screen** on phones, with the same wheel, art, 2.4 s spin and navigation.
2. **Adjust plan** (optional): 30 min–2 h, energy, home or out, free only. The wheel only lands on categories that can work.
3. **Clear plans:** why this plan, cost (free / cost varies), at home / out, what you'll need, and honest assumptions (no weather, hours or travel checks).
4. **Change this activity:** swap one item, keep the rest, preview if times shift, undo.
5. **Tonight's plan:** Plan B, Change time, Copy plan and Add to calendar (local `.ics`). Saved plans keep a revision history.
6. **Do again / Try something different** from the family's own completed plans.
7. **Optional measurement** (account panel, off by default) to measure friction later, with consent.

## Regression risks to review

- Planning moved from the inline script to `src/family-fit.js`. Quick Spin scoring is the same formula, but the selected plan for a given spin count can differ from before.
- Saved plans now use schema v2 (`mode`, `windowMinutes`). The server still accepts v1, so old clients keep working. The Plus private-suggestion feedback reads both versions.
- `index.html` grows by about 12 KB gzipped.
- On phones the "who is helping choose?" card now comes after the wheel.

## Migration plan (on approval only)

1. Review the two additive migrations: `…080000_product_intelligence`, `…090000_plan_revisions`.
2. A preview deploy applies them to the preview DB branch. Verify there with a synthetic account under founder supervision.
3. Merging to `main` applies them in production. Netlify takes an on-publish snapshot first.

## Rollback plan

- **Code:** revert the PR merge commit. The app tolerates the extra column and table.
- **Data:** only if needed, drop the new column/constraint/table (VALIDATION §Database). Pre-existing data is unaffected either way.
- **Analytics:** a single household can turn it off (deletes its events). Globally, the feature does nothing until a parent opts in.

## Requested founder decisions

1. **Activate optional measurement in production?** The code is complete and off by default. Merging adds the consent checkbox for signed-in parents plus a daily retention job.
2. **Age-band / accessibility preferences in Adjust plan?** The engine supports strict age filtering, but the catalog has no verified age data. Collecting it is a data-governance decision (FR-14).
3. **Parent-defined budget maximum:** add prices to the catalog first, or keep "Free only" (FR-16)?
4. **Shared plans beyond copy/export** (invites, voting, links) need an authorized mechanism and isolation design.

## Open issues

- Hosted preview QA with a synthetic account (Identity + preview DB) — NOT RUN.
- Two pre-existing visible tap targets under 44 px remain.
- Run the parent-test protocol draft (`PARENT_TEST_PROTOCOL.md`) only after approval.
