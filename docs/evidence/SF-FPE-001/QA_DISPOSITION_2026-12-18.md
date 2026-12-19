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

## 3. Founder decisions — resolved Dec 18 (14:07 ET)

| # | Decision | Founder answer | Effect |
|---|---|---|---|
| 1 | Early completion of a future plan | **Fix** | SF-RQ-EC-01, commit `8ef8e88` (below) |
| 2 | Positive Plus on preview | **Free only** | RQ-03.30 WAIVED for this release. No Stripe test mode on the preview. Plus is not qualified and must not be claimed. |
| 3 | Preview-only analytics activation (H-14) | **Confirmed** | RQ-05.04…21 unblocked for Gideon: deploy-preview context only, then restore. Production stays off. |

### SF-RQ-EC-01 — a scheduled plan cannot be completed before it starts

- **Server** (`household-plans.mjs`): `complete` refuses a plan whose `startAt` is in the future with `409 plan_not_started`, and records nothing. Plans without `startAt` (kept "from now", legacy v1) and plans that have already started complete as before.
- **UI:** history shows no **Mark complete** for a plan that hasn't started yet. It shows "You can mark this plan complete once it starts."
- **Failing first:** `sf-rq-ec01-before.txt` (expected 409, actual 200) and `sf-rq-ec01-browser-before.txt` (Mark complete offered on tomorrow's plan).
- **After:** `sf-rq-ec01-after.txt`; `sf-rq-ec01-browser-matrix.txt` (14/14 browser suites at 320/390/768/1440). Unit + DB: 128/128. CI on `8ef8e88`: all four jobs green, and both new tests are in CI.
- **Rollback:** reverting to `ac0ea2e` removes the guard. That changes behaviour only and has no data-integrity impact.

### New immutable hosted target (supersedes `6b257bb4…`)

| | |
|---|---|
| Commit | `8ef8e88d3ef4ff2c68ff7af9cb37b2a88eccc099` (= `e01352b` + SF-RQ-EC-01) |
| Deploy | `6b258631514d2fe3de3432e6`, context `deploy-preview`, DB branch `feature/sf-fpe-001-friction-first`, **no migrations**, secret scan 0 / 223 |
| Permalink | `https://6b258631514d2fe3de3432e6--spinfamily-app.netlify.app` |
| Production | unchanged: `6b08455d401e504a430bc5ed` = `ac0ea2e` (re-checked Dec 18 after this deploy) |

### SF-RQ-EC-02 — Mark complete appears at the scheduled start without a reload (Gideon, Dec 18)

- **Defect:** with history open, a plan crossing its start time stayed without Mark complete until history rendered again (0, 0, 1; expected 0, 1, 1). Introduced by SF-RQ-EC-01.
- **Fix (`83a4e4e`):** one timer, re-armed for the earliest displayed start and re-checked at least hourly, swaps the hint for exactly one Mark complete in place. Focus and loaded history are preserved. It also re-checks on visibilitychange (visible), pageshow and focus. The timer is cancelled on every history update, logout and account switch. A row is revealed only if its current record is still open and not replaced or completed. Revealing never writes anything, and the server's `409 plan_not_started` stays authoritative.
- **Failing first:** `sf-rq-ec02-before.txt` (0 instead of 1 on `8ef8e88`).
- **Regression `tests/browser-sf-rq-ec02.cjs`, at 320/390/768/1440**, with a controlled clock:
  - transition without reload
  - background/resume (timers dropped while suspended; the test fails if the resume handler is removed)
  - reschedule before the old deadline
  - account switch or logout before the deadline
  - completed and replaced rows
  - exactly one button, and no write until a click
- **Results:** 128/128 unit + DB, including the early-completion DB test (`sf-rq-ec02-unit-with-postgres.txt`); 15/15 browser suites, including the Retry regression (`sf-rq-ec02-browser-matrix.txt`).
- **CI:** the first two CI runs failed in the resume case because the test was environment-sensitive under CI's headless-shell fake clock. The test was hardened in `c676d7d`, `bd58672` and `c570959`; the app is unchanged since `83a4e4e`. CI is green on `c570959`, and the browser job passed 3 runs in a row.

### Current immutable hosted target (supersedes `6b258631…`)

| | |
|---|---|
| Commit | `c570959866f1438e9c485f5ac28d055544be002d`. App code is identical to `83a4e4e`; later commits are test-only. |
| Deploy | `6b25f512462263d7151e8805`, `deploy-preview`, DB branch `feature/sf-fpe-001-friction-first`, **no migrations**, secret scan 0 / 228 |
| Permalink | `https://6b25f512462263d7151e8805--spinfamily-app.netlify.app` |
| Production | unchanged: `6b08455d…` = `ac0ea2e` |

Gideon's 113 case IDs are now mapped one-to-one in `RQ_CASE_LEDGER_113.md`, which also gives the committed-write method for RQ-04.20…24.

## 4. J01 Gate-1 (Gideon's definition, Dec 18)

**Gate-1 PASS** requires two things:
- Production is unchanged: `app.spinfamilyapp.com` serves `6b08455d…` = `ac0ea2e`.
- A guest smoke test succeeds **on the venue device and network** before testers begin: load the app, spin, check that a usable result appears, and Keep it with no registration or payment.

Record the time, device, network type, deploy ID and outcome. Record no personal data. If the build differs or the flow fails, pause the demo and report the blocker.

**Status: PENDING.** Production is unchanged as of Dec 18. Only the venue check can close Gate-1.

J01 feedback covers production only. Do not show the preview or attribute candidate features to testers. Gate-1 grants no merge, publish, billing or analytics authorization.

## 5. Hosted re-run script addendum (for Gideon)

Target the immutable permalink `https://6b25f512462263d7151e8805--spinfamily-app.netlify.app` (= `c570959`). Also leave history open across a plan's start time: Mark complete must appear without a reload (SF-RQ-EC-02). Also check that tomorrow's plan shows no Mark complete (SF-RQ-EC-01). Run H-0…H-16 from `HOSTED_RELEASE_QUALIFICATION.md` with this added step:

| Step | Action | Expected |
|---|---|---|
| H-9b SF-RQ04-01 | After H-9 shows "We couldn't confirm the save", press **Use Plan B** (or **Confirm new time**) twice more, then Cancel, Copy plan and Add to calendar. Then tap Retry three times quickly. | Exactly one Retry visible under Tonight's plan throughout. Cancel does not say "unchanged". One replay request in the Network tab. One new version, no duplicate. |
