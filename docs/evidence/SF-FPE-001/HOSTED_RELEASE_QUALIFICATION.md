# SF-FPE-RQ-001 — Hosted release qualification

**Status: PARTIAL — local qualification complete; hosted execution (RQ-02 … RQ-05) handed off to the founder / Gideon.**
The founder decided (2026-12-12 00:28 ET) that the Netlify-protected hosted portion will be run by Gideon or the founder separately. Claude did not get past the Netlify team login, so **no hosted write was made, no synthetic identity was created, and the preview analytics flag was never set.** PR #34 is a draft. Not merged, nothing deployed to production, no live billing change.

## Reviewed and deployed SHAs

| | SHA / ID |
|---|---|
| Reviewed by Gideon | `5ec6da56b6bb9618044abc056ee68b9c54a79bd7` |
| Candidate after release-blocking fixes | `303343b3d15216a654679c4c7eb43d0700fe4bda` (`44872e8` RQ-04 fix, `303343b` RQ-06 guards) |
| Protected preview deploy | `6b1cd50b8d4e0e548ccdc70d` → commit `303343b`, context `deploy-preview` |
| SF-RQ04-01 fix (Dec 18) | `e01352b04965b513a82a968310d82da90049ae5d`, preview deploy `6b257bb4c57d5e862b59b80e` (no migrations, secret scan 0/212). superseded by `8ef8e88` / deploy `6b258631514d2fe3de3432e6` (adds SF-RQ-EC-01). **Hosted re-run targets `6b25f512462263d7151e8805` (`c570959`, adds SF-RQ-EC-02)** — see `QA_DISPOSITION_2026-12-18.md` (adds step H-9b). |
| Production (unchanged) | `main` = `ac0ea2e`, deploy `6b08455d401e504a430bc5ed` |

## Founder authorizations (recorded 2026-12-12)

| Authorization | Answer |
|---|---|
| Create synthetic QA accounts on the preview | Yes — 2 accounts, on founder-controlled mailboxes `dion@spinfamilyapp.com` and `hello@spinfamilyapp.com`; cleanup via in-app account deletion |
| Drive the preview in a browser on the founder's computer | Yes, but Claude in Chrome was unavailable. In the built-in browser the preview returned 401 → Netlify login. The founder then chose to run the hosted portion himself or through Gideon. |
| Activate analytics for deploy previews only, then switch off | Yes — `SPINFAMILY_PRODUCT_ANALYTICS=enabled` on the deploy-preview context only, removed after testing; production stays off |

**Safeguard:** if either address already belongs to an existing live account, Claude will not sign into it or delete it, and will ask for an alternative.

## RQ-01 — Environment verification (read-only, before any write)

| Check | Evidence | Result |
|---|---|---|
| Candidate SHA | Netlify deploy record `6b1cd50b…`, `commit_ref` = `303343b…` | PASS |
| Visitor protection | Project access controls: `requiresSSOTeamLogin: true`, scope `non_production`. Built-in browser: the unauthenticated request to the preview returned **HTTP 401** and redirected to app.netlify.com | PASS |
| Database isolation | `database_branch_id` = `feature/sf-fpe-001-friction-first` (production uses `production`) | PASS |
| Migration state | Preview branch has all four candidate migrations, receipts: `6b18fda8…` (`…080000_product_intelligence`, `…090000_plan_revisions`), `6b19be05…` (`…150000_plan_lineage`), `6b1cd50b…` (`…20261212010000_revision_guards`). Production: none pending | PASS |
| Secret scan | 0 matches / 205 files | PASS |
| Billing environment | Code policy refuses live Stripe keys outside production (`lib/billing-policy.cjs`, tested). Hosted `/api/billing/status` reading: **handed off** (step H-0) | HANDED OFF |
| Analytics default | Not set on any context (never changed by Claude). Hosted consent `available:false` reading: **handed off** (step H-0) | HANDED OFF |

## Release-blocking defects found and corrected during qualification

SF-RQ04-01 (Gideon, Dec 12) is closed locally at `e01352b`; see `QA_DISPOSITION_2026-12-18.md`, which also dispositions the 108 blocked hosted cases.

| ID | Defect (verified failing first) | Fix | Evidence |
|---|---|---|---|
| RQ-04 | Keeping a new plan while a revision was unconfirmed replaced its save job and retry. A Plan B confirmed while the first Keep was still in flight was treated as a guest change and then overwritten. | One save at a time: an in-flight or unconfirmed save blocks another Keep, Plan B or reschedule, and the parent is offered Retry for the pending job | `tests/browser-rq-recovery.cjs` (timed out before; passes at 320/390/768/1440); `sf-fpe-002/rq-04-*.txt` |
| RQ-06 | After a rollback to `ac0ea2e`, legacy code could complete a replaced revision, and a legacy single-row delete could leave dangling lineage | Migration `20261212010000_revision_guards`: CHECK `saved_plans_superseded_not_completed` + AFTER DELETE trigger removing the whole logical plan | `tests/rq06-rollback-guard-postgres.test.cjs` against the real `ac0ea2e` code (failed before, passes after; also in CI); `sf-fpe-002/rq-06-*.txt` |

Local and CI totals at `303343b`: **127/127** unit + DB tests on disposable PostgreSQL. **12/12** browser suites pass at 320/390/768/1440. CI: all four jobs pass, including rollback and RQ-04.

## RQ-02 … RQ-05 — hosted execution (handed off)

**Executed by Claude: none** (blocked at the Netlify team login, then reassigned by the founder).
**Synthetic identity inventory: none created by Claude.**
Each local equivalent below already passes; the hosted run confirms the same behaviour against real Identity and the preview database.

### Hosted test script (for Gideon / founder)

Target: `https://6b1cd50b8d4e0e548ccdc70d--spinfamily-app.netlify.app` (= `303343b`; use the permalink so later commits can't change the code under test). Sign in to Netlify first. **Use only synthetic accounts.** Record every identity you create in the inventory table.

| Step | Action | Expected | Local equivalent (passing) |
|---|---|---|---|
| H-0 | Open DevTools. `fetch('/api/billing/status').then(r=>r.json())` and `fetch('/api/product/consent')` while signed out | Billing reports a non-live / not-ready state, with no live keys; consent returns 401 (signed out) | `billing-policy`, `gdr-consent-postgres` |
| H-1 Guest | Spin, Adjust plan (1 h · stay home · free), Change this activity, Undo, Keep, Copy plan, Add to calendar | Plan respects every choice; "not saved (guest)"; copied text and .ics hold activities and times only | `browser-friction-first` |
| H-2 Register A | Create a free account with QA address A, confirm via email, sign in | "Free household" shown; the household is created | `browser-account-nav` |
| H-3 Persist | Keep a plan, Change time (tomorrow 6:30 PM), Plan B (1 h, low energy), reload | After reload, "Your plan for …" with the same activities and time; history shows "Version 3"; progress counts **1** plan | `browser-gdr-lifecycle`, `gdr-revisions-postgres` |
| H-4 Complete / streak | Mark complete; reload | Completed count and streak go up by 1; replaced versions show no "Mark complete" | `browser-history`, `plan-revisions-postgres` |
| H-5 Memory | "Do again", then "Try something different" | Do again reopens the same activities; Try something different leaves out recent ones | `browser-friction-first` (household) |
| H-6 Plus boundary | As Free, try to add a custom activity | Refused ("Plus required"); no checkout is started | `release-lifecycle`, `billing-policy` |
| H-7 Isolation | Sign out → guest → register/sign in B (QA address B) | B sees none of A's plans, history or kept plan; the guest plan is cleared at sign-in | `browser-account-isolation` |
| H-8 Mid-spin logout | As A, tap SPIN and sign out within 2 s | No result appears afterwards; SPIN enabled | `browser-sf-fpe-003` (GDR-007) |
| H-9 Lost response | DevTools → Network → set "Offline" just after tapping "Use Plan B", then back online and tap Retry | "May already be saved" message; after Retry: one new version, no duplicate | `browser-sf-fpe-003` (GDR-008), `browser-rq-recovery` |
| H-10 Overlap | While H-9's change is unconfirmed, spin and Keep a new plan | Blocked with "still unconfirmed… Retry"; nothing lost | `browser-rq-recovery` |
| H-11 Simultaneous | Two tabs as A; Plan B in tab 1, then Plan B in tab 2 | Tab 2: "already changed on another screen… Nothing was overwritten" | `plan-revisions-postgres` (concurrency) |
| H-12 Mobile/desktop | Repeat H-1 at a phone width and on desktop | SPIN and Adjust plan visible without scrolling; no overflow | capture metrics, all browser suites |
| H-13 Analytics off | Account panel as A | No usage-measurement option (not activated) | `browser-gdr-lifecycle` |
| H-14 Analytics on (preview only, if authorized) | Set `SPINFAMILY_PRODUCT_ANALYTICS=enabled` on the **deploy-preview** context only and redeploy the preview. Opt in → spin → opt out → unset the flag → redeploy | Opt-in works; events are accepted; opt-out reports deletion; after unsetting, an opted-in parent can still opt out and opt-in is refused | `gdr009-consent-postgres`, `browser-sf-fpe-003` (GDR-009) |
| H-15 Delete | For A and B: Account → Delete account → type DELETE | Data and login removed; signing in again fails | `account-delete` boundary tests |
| H-16 Production check | Confirm production deploy is still `6b08455d…` and its env has no analytics flag | Unchanged | — |

### Synthetic identity inventory (fill in during the hosted run)

| Identity | Created (time, by) | Used for | Deleted (time, method) | Confirmed gone |
|---|---|---|---|---|
| QA A | | | | |
| QA B | | | | |

The founder named `dion@spinfamilyapp.com` and `hello@spinfamilyapp.com`. **Before using either, check that it isn't already a real account on the live app.** If it is, use a different synthetic address and don't delete the real account.

## RQ-06 — Rollback strategy (final)

1. **Before merging:** confirm Netlify takes an on-publish production DB snapshot (it does for production deploys).
2. **Migrations at merge (all additive):** `…080000_product_intelligence`, `…090000_plan_revisions`, `…150000_plan_lineage`, `…20261212010000_revision_guards`.
3. **To roll back code:** redeploy `ac0ea2e` (or revert the merge). Do **not** drop any column, table, constraint or trigger. The guards keep legacy code from completing replaced revisions (it fails closed with a 503), and they make legacy deletes remove whole plans. No household records are lost. Validated: `rollback-compat-postgres` and `rq06-rollback-guard-postgres` (legacy reads, saves, completes and deletes correctly).
4. **To roll forward:** redeploy the candidate. Rows written by legacy code are read as their own single-revision plans (validated).
5. **Destructive schema removal** is not part of rollback. Only consider it later, as a separate, founder-approved migration after a backup.
6. **Analytics:** stays unset in production. If it was ever enabled, unsetting it stops collection immediately while opt-out and deletion keep working.

## Production release checklist (for a future, separately authorized release)

- [ ] Gideon accepts this package
- [ ] Founder authorizes the merge in writing
- [ ] Hosted QA (RQ-02…RQ-05) passed, synthetic identities deleted and confirmed gone
- [ ] Preview analytics flag removed; production `SPINFAMILY_PRODUCT_ANALYTICS` confirmed unset
- [ ] Stripe production keys and price IDs unchanged ($7/$75); no live charge during release
- [ ] Merge PR #34 → watch the production deploy: four migrations applied, snapshot taken, secret scan clean
- [ ] Production smoke test (guest only): first screen, Quick Spin, Adjust plan, Keep (guest), Copy, Calendar
- [ ] Rollback plan above on hand; on-call owner named

## Remaining defects and residual risks

- **No known open defects** in the candidate (`303343b`). Two release-blocking defects found during qualification (RQ-04, RQ-06) are fixed and covered by tests.
- **Residual: hosted behaviour unverified.** Real Identity (email confirmation, session refresh, Google sign-in), the preview database under real latency, and cross-device use haven't been exercised. Mitigation: hosted script H-0…H-16.
- **Residual: Identity is shared site-wide.** Hosted tests create real users of app.spinfamilyapp.com until deleted (H-15).
- **Residual: rollback degradation.** Legacy code returns a 503 instead of a friendly message when someone tries to complete a replaced version (fails closed, no data loss).
- **Residual: heuristic data.** Typical-hours windows and cost/setting metadata are conservative estimates, not venue facts.
- **Not validated by parents.** All evidence is synthetic.

## Updated RICC reconciliation (sanitized)

| Field | Value |
|---|---|
| Asset | AST-0087 / PORT-BASE-025 (verify; don't duplicate) |
| Orders | SF-FPE-001 → SF-FPE-002 → SF-FPE-003 → SF-FPE-RQ-001 |
| Candidate | `303343b` on draft PR #34; preview `6b1cd50b…` |
| Maturity | Unchanged: Pilot / In Production (candidate not released) |
| Qualification state | Local: PASS. Hosted: handed off (founder/Gideon). Production: not authorized |
| Skill | SK-F115 / RL-SKILL-SPINFAMILY-FRICTION-FIRST-001 — Candidate v0.3 (adds: one-save-at-a-time; database guards for rollback) |
| Evidence | This file; `SF-FPE-003_RESPONSE.md`; `GIDEON_REVIEW_RESPONSE.md`; `RELEASE_CANDIDATE.md`; `VALIDATION.md`; `sf-fpe-002/` |
