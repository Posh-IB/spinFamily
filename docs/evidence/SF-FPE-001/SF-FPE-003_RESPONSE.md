# SF-FPE-003 — Final corrective assurance response

**Reviewed HEAD:** `0e7740c` · **Corrected code:** `eb11329113913c5acbda93e5ad61c389c33c12cc` (commits `d049356`, `eb11329`) · **PR #34:** draft, unmerged
**Protected preview:** deploy `6b1cc12c3c53cacec8ab90ee` = `eb11329`, context `deploy-preview`, DB branch `feature/sf-fpe-001-friction-first`, migrations applied: **none** (no new migration in this sprint), secret scan 0 / 186 files.
**Production:** unchanged — `main` = `ac0ea2e`, deploy `6b08455d401e504a430bc5ed`. Analytics not activated anywhere; no live billing change; no hosted identity created.

Synthetic evidence only (local disposable PostgreSQL 16, mocked Identity, in-memory API, subjects `qa_a` / `qa_b`). Not parent validation.

## Failing-first reproductions

| Item | Reproduction | Before (`0e7740c`) | After (`eb11329`) |
|---|---|---|---|
| GDR-007 | `FPE3_ONLY=007 node tests/browser-sf-fpe-003.cjs` | **fail** — spin control still disabled after logout mid-spin (pending 2.4 s timer survives the boundary) | pass at 320/390/768/1440 |
| GDR-008 | `FPE3_ONLY=008 …` | **fail** — committed revision with a dropped response was reported as a plain failure; a retry minted a new UUID | pass |
| GDR-009 | `tests/gdr009-consent-postgres.test.cjs` + `FPE3_ONLY=009 …` | **fail** — with collection disabled, an opted-in household was reported as "off" and could not revoke; the client hid the control | pass |
| Budget total | `tests/gdr-sf-fpe-003-engine.test.cjs` | **fail 2/2** — known costs could sum past the maximum (latent until priced activities exist) | pass 2/2 |
| Rollback | `tests/rollback-compat-postgres.test.cjs` (`ROLLBACK_OLD_ROOT` = checkout of `ac0ea2e`) | n/a (new assurance) | pass locally and in CI |

Outputs: `sf-fpe-002/sf-fpe-003-*-before.txt` and `*-after.txt`.

## Corrective trace

| ID | Root cause | Correction | Evidence | Status |
|---|---|---|---|---|
| **GDR-007** Animation lifecycle | The spin `setTimeout` and the 80 ms "Spin again" timer were untracked and never checked the planner generation. | Both timers are stored, **cancelled in `resetPlannerState()`**, and generation-checked before running. The spin button is re-enabled and the stale "wheel chose" status is cleared at every boundary. The 2.4 s duration is unchanged. | Parent A spins (motion on), signs out 0.5 s in, waits past 2.4 s: no results, no cards, button enabled. Then A → Spin again → signs out → **Parent B signs in**: no result, no kept plan, nothing from A. | **PASS** |
| **GDR-008** Revision idempotency | Each attempt built a new `crypto.randomUUID()` revision, and `api()` lumped "no response" in with confirmed errors. | A save is a **job built once** (one UUID, frozen payload) and retried as-is. `api()` marks network drops and 5xx as **uncertain**, and definite 4xx answers as **confirmed failures**. Parents see "We couldn't confirm … it may already be saved. Retrying is safe and won't create a duplicate." Further changes wait until the pending one is confirmed. `plan_accepted` / `plan_replanned` events fire **once per record**. The server already returns 200 for an identical retry and `plan_id_conflict` for a different body under the same UUID. | A committed revision's response is aborted, then the parent taps Retry: **byte-identical request bodies**, **1 logical plan**, **1 new revision**, **1** `plan_accepted`, **1** `plan_replanned`. The kept plan is unchanged until confirmed. | **PASS** |
| **GDR-009** Revocation vs activation | `product-consent` refused every POST and reported `enabled:false` whenever `SPINFAMILY_PRODUCT_ANALYTICS` was unset. | **Opt-out + event deletion and status reads work while disabled.** Opt-in returns 503, and events return 503 (no collection). The client shows a participant their consent as "paused" with a working opt-out; non-participants see nothing. Generation guards are unchanged. **Revocation survives reactivation**; a participant who never revoked resumes under their earlier consent. | Server: activation → opt-in → collect → disable → collection 503 / opt-in 503 / GET shows `enabled:true, available:false` → revoke deletes 1 event → reactivate → revoked household gets 403, the other resumes. Browser: the same journey at 4 widths. | **PASS** |

## Additional assurance

- **Budget aggregation.** A budget maximum now caps the **sum** of known costs: in plan search, in replacement options, and in `applyReplacement` (which throws `constraint_violation: over budget total`). Under a cap, unknown-cost activities are still excluded. Tested with a priced catalog at maximums of 0, 400, 800 and 1000¢, plus replacement and Plan B.
- **Plan B for a plan that has already begun (intentional).**
  - If the scheduled start is in the past, Plan B builds from **now**, for the newly chosen window. The parent picks "Time we have now", and the original activities are preferred where they still fit.
  - Per-activity progress isn't tracked, so Plan B doesn't assume which activities are done, and it never marks anything complete.
  - The original stays the kept plan until the parent confirms. For saved plans, the old revision is marked replaced in history and never deleted.
  - If the plan hasn't started, Plan B keeps the scheduled start. Only **Change time** moves the date. (Tests: `gdr-engine` "GDR-006 Plan B keeps the scheduled start …", including the "already started" case.)
- **Rollback compatibility (v1 + v2).** The production code at `ac0ea2e` was run against the full candidate schema with v1, v2, revision and persisted-constraint rows:
  - It lists every row, and the old client can render v2 activities.
  - It saves v1, rejects v2 bodies with 422 (no partial writes), completes the current revision, and deletes.
  - **Roll forward:** the candidate reads old-code rows as their own lineage (revision 1), keeps lineage, constraints and supersession for v2 rows, counts logical plans correctly, and can revise a plan the old code created.
  - **Documented degradation:** while rolled back, old code ignores `superseded_by`, so it would let a parent complete a replaced revision. Old Plus suggestions read only v1 plans. Nothing is lost or rewritten.
  - This now runs in CI (database-migration-tests step fetches `ac0ea2e`).
- **Scope.** No new product features, migrations, vendors or dependencies were added in this sprint.

## Verification

| Check | Result |
|---|---|
| `npm test` on disposable PostgreSQL (with rollback checkout) | **125 / 125** pass, 0 skipped |
| `npm test` without DB (as CI unit) | 116 pass, 9 skipped (DB/rollback-gated), 0 fail |
| Browser matrix, all **11** suites at 320/390/768/1440 | **all pass** (`sf-fpe-002/sf-fpe-003-browser-matrix.txt`) |
| CI on `eb11329` | static-and-timing ✔ · boundary-tests ✔ · database-migration-tests ✔ (incl. rollback step) · browser ✔ (incl. `browser-sf-fpe-003`) |
| Preview | `6b1cc12c…` = `eb11329`, isolated DB branch, SSO-protected, secret scan clean, no migrations pending |

## Release disposition

**Corrected — returned for final assurance review. Not merged. Not production-ready. Not validated by parents.**
Open gates are unchanged except for closures: hosted authenticated QA (needs authorization for synthetic identities), founder decisions (analytics activation, age/accessibility data, catalog prices, collaboration scope), merge authorization, and the parent pilot.
