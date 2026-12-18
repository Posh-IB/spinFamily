# QA disposition — SF-RQ04-01 and Gideon's hosted checkpoint (2026-12-18)

**Scope (founder order, Dec 18):** repair SF-RQ04-01; disposition the 108 blocked hosted, consent and isolation cases; give a J01 Gate-1 position for the Dec 19 venue/tester check. No new features. PR #34 stays draft. Nothing merged, nothing deployed to production, no analytics activation, no hosted identities created, no live billing change.

## 1. SF-RQ04-01 — CLOSED locally; hosted re-check pending

| | |
|---|---|
| Defect (Gideon, Dec 12, High) | After an uncertain save, pressing **Use Plan B** or **Confirm new time** again removed the Retry control (1 → 0). |
| Root cause | The blocked second confirm wrote plain text into `#tonightStatus`, which also held the only Retry button. |
| Fix (`e01352b`) | The unconfirmed save owns its own status region (`#pendingSaveStatus`) with one Retry bound to the original job. No other message writes there. Retry is disabled while a retry is in flight. Cancel no longer says "unchanged" while a change is unconfirmed. Copy and calendar export say they hold the last confirmed plan. Plan B success copy names the plan's day ("your plan for Friday"), not always "tonight". |
| Failing first | `sf-fpe-002/sf-rq04-01-before.txt`: on `635ee0e`, "Change time: Retry survives repeat confirm", actual 0, expected 1. |
| After | `sf-fpe-002/sf-rq04-01-after.txt`: PASS at 320/390/768/1440, Change time and Plan B. |
| Cases covered (`tests/browser-sf-rq04-01.cjs`) | Uncertain save → 1 Retry · repeat confirm ×2 → still 1 Retry, no new POST · cancel → 1 Retry, no "unchanged" · copy → 1 Retry · .ics export → 1 Retry · 3 rapid Retry taps → exactly 1 replay, byte-identical to the lost request · success message · one lineage, 3 records at the end. |
| Regression | 127/127 unit + DB on PostgreSQL 16 (`sf-rq04-01-unit-with-postgres.txt`); 13/13 browser suites (`sf-rq04-01-browser-matrix.txt`); CI on `e01352b`: all four jobs green in the three workflows (identity/billing boundary, demo QA, browser smoke). The new suite is in CI. |
| Protected preview | Deploy `6b257bb4c57d5e862b59b80e`: `commit_ref` = `e01352b…`, context `deploy-preview`, `database_branch_id` = `feature/sf-fpe-001-friction-first`, **no migrations applied**, secret scan 0 matches / 212 files, SSO team login on non-production. Permalink: `https://6b257bb4c57d5e862b59b80e--spinfamily-app.netlify.app`. |
| Production | Unchanged: deploy `6b08455d401e504a430bc5ed` = `ac0ea2e`. |

Gideon's 2 local failures were both SF-RQ04-01 (Change time and Plan B paths). Both now pass. **Hosted confirmation still required** on the `6b257bb4…` permalink (steps H-9 and H-10 plus the repeat-confirm check below).

## 2. The 108 blocked cases — disposition by class

Gideon's tally: 74 pass, 2 local failures (SF-RQ04-01), 108 blocked, 5 not run. His per-case ledger was not found in the repo, PR #34 or Notion. The table below works at class level. **The 108 count is Gideon's; a 1:1 mapping needs his case IDs.**

Disposition codes:
- **LC** — local coverage passing; the hosted run only confirms it on real Identity and the preview database.
- **HR** — hosted-only residual; it cannot be proven locally.
- **FD** — founder decision or authorization needed first.

| Class | Why it was blocked | Local evidence now passing | Disposition | Owner · unblock condition | Needed for Dec 19? |
|---|---|---|---|---|---|
| Controlled delay | No way to slow hosted responses from the test harness | `browser-rq-recovery`, `browser-sf-fpe-003` (GDR-008) | LC + HR | Gideon · DevTools throttling on `6b257bb4…` | No (candidate not shown) |
| Overlap (second keep / Plan B while unconfirmed) | Depends on delay | `browser-rq-recovery`, `browser-sf-rq04-01` | LC + HR | Gideon · same session as delay | No |
| Response loss | Depends on dropping one response | `browser-sf-rq04-01` (byte-identical replay), `browser-sf-fpe-003` | LC + HR | Gideon · DevTools Offline after tap (H-9) | No |
| Offline recovery | Same as above | `browser-rq-recovery`, `browser-sf-rq04-01` | LC + HR | Gideon · H-9 / H-10 | No |
| Positive Plus | No Stripe test-mode Plus account on the preview; live billing is out of scope | `stripe-entitlement`, `billing-policy`, `release-lifecycle` (Free refused) | FD + HR | Founder · authorize Stripe **test-mode** keys on the deploy-preview context only, or accept "Free boundary only" for this release | No |
| Activated consent lifecycle | `SPINFAMILY_PRODUCT_ANALYTICS` unset everywhere (correct default) | `gdr009-consent-postgres`, `gdr-consent-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | FD + HR | Founder · authorize preview-only flag (H-14), then unset | No |
| Exact widths hosted (320/390/768/1440) | Hosted run used one viewport | All 13 browser suites, 4-width matrix | LC + HR | Gideon · DevTools device sizes on the permalink | No |
| Cleanup (QA A deletion) | QA A is kept for B isolation | `account-deletion`, boundary tests | HR (sequenced) | Gideon · delete A **after** B isolation passes (H-15) | No |
| B registration and isolation | B never registered | `browser-account-isolation` (4 widths), `household-boundary` | HR | Gideon / founder · register B on `hello@spinfamilyapp.com`, run H-7, then delete A and B | No |
| Direct email confirmation evidence | Confirmation mail not captured | — (Netlify Identity sends it; no local equivalent) | HR | Founder · screenshot the confirmation mail and link for A and B, with addresses redacted | No |
| No direct DB count | Preview database not queried | `plan-revisions-postgres`, `gdr-revisions-postgres`, `browser-sf-rq04-01` (record counts) | HR | Gideon · read-only count on the preview branch (Netlify DB console) of `saved_plans` rows per lineage for A, before deletion | No |

**5 not-run cases:** the IDs are not in what I can reach. Please send the list. They will be dispositioned the same way.

**Summary:** every blocked class except direct email evidence has passing local coverage. None is a known defect. All remain **unqualified on hosted** until Gideon (or the founder) runs them on `6b257bb4…`. Two classes need a founder authorization first (Plus test mode, preview analytics). No class blocks the Dec 19 check under the J01 position below, because Dec 19 does not use the candidate.

## 3. Founder decisions open

1. **Early completion of a future plan** (Gideon: "app permitted early completion of a future plan — confirm intended behavior"). Current behaviour: a kept plan for tomorrow can be marked complete today. Not changed (product freeze). Options: (a) intended — record it as accepted; (b) block completion before the plan's start time. Option (b) is a behaviour change and needs your go-ahead.
2. **Positive Plus on preview:** authorize Stripe test-mode on deploy-preview only, or accept Free-boundary-only evidence for this release.
3. **Preview analytics activation (H-14):** already authorized on Dec 12 for preview only. Confirm it still stands for Gideon's run.

## 4. J01 Gate-1 position for the Dec 19 venue/tester check

- **Testers use production only:** `https://app.spinfamilyapp.com`, deploy `6b08455d…` = `ac0ea2e`. The PR #34 candidate is behind Netlify SSO and is **not** shown to testers.
- **J01 describes production, not PR #34.** The Notion LSP update (Dec 17) already says the J01 summary is a historic description of existing production, not proof the new release is accepted. Keep that wording. Do not cite friction-first features, Plan B, Change time or SF-RQ04-01 as what testers saw.
- **Gate-1 for Dec 19 = production is unchanged and reachable.** Verified today: production deploy is still `6b08455d…`, and nothing on PR #34 touched it. Plan one ≤2-minute smoke on the venue network/device before testers arrive: load, Spin, Keep as guest.
- **Synthetic vs. parent evidence:** no result in this record is parent validation. Tester feedback on Dec 19 is about production `ac0ea2e`, not the candidate.
- I found no written definition of "Gate-1" in the repo or Notion. If Gideon's Gate-1 means something more, send it and this section will be re-checked.

## 5. Hosted re-run script addendum (for Gideon)

Target the immutable permalink `https://6b257bb4c57d5e862b59b80e--spinfamily-app.netlify.app` (= `e01352b`). Run H-0…H-16 from `HOSTED_RELEASE_QUALIFICATION.md` with this added step:

| Step | Action | Expected |
|---|---|---|
| H-9b SF-RQ04-01 | After H-9 shows "We couldn't confirm the save", press **Use Plan B** (or **Confirm new time**) twice more, then Cancel, Copy plan and Add to calendar. Then tap Retry three times quickly. | Exactly one Retry visible under Tonight's plan throughout. Cancel does not say "unchanged". One replay request in the Network tab. One new version, no duplicate. |
