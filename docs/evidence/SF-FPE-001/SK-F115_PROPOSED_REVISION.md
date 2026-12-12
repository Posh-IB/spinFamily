# SK-F115 / RL-SKILL-SPINFAMILY-FRICTION-FIRST-001 — proposed revision (Candidate v0.3)

**Status: Candidate. Not official.** Treat SK-F115 and RL-SKILL-SPINFAMILY-FRICTION-FIRST-001 as aliases of one skill; reconcile the version in the master register. This revision adds what SF-FPE-002 showed the v0.1 loop missed. No efficacy claim is made until a governed parent pilot.

## Inputs
- Verified base SHA, deploy commit, and preview metadata (context, DB branch, migration receipts)
- Existing automated suites, plus a disposable database
- Governed parent feedback only, if any (none was available for SF-FPE-001/002)

## Loop
1. **Baseline.** Measure the first-screen primary action, the words before it, dead ends and constraint violations at 320/390/768/1440.
2. **Register friction** with an evidence type (observed / hypothesis / parent). Never invent frequency.
3. **Prioritize:** blocking and major items first.
4. **Resolve** on the existing stack. Hard constraints exclude; unknown data is never treated as verified.
5. **Validate:** unit + real DB + browser, and a synthetic before/after task script.

## New mandatory checks (from SF-FPE-002)
- **State lifecycle:** every client-side planner surface has one reset path, used at logout, account switch, deletion and uncertain sessions. Every async continuation carries an account generation and is dropped if the generation has changed. Test A → logout → guest → B with deliberately delayed responses.
- **Idempotent canonicalization:** any `normalize()` must satisfy `f(f(x)) = f(x)`. Test it, and re-validate at the point of applying a change, not only when offering it.
- **Whole-result feasibility:** don't offer a choice (e.g. a wheel category) unless a complete result exists for it. Check before animating.
- **Consent as a lifecycle:** require deployment-level activation separate from user opt-in. Report revocation as done only after server confirmation. Handle missing tenant/household explicitly. Guard every async path by generation.
- **Logical vs revision identity:** metrics count logical entities. Deletion semantics leave no dangling lineage. Retries are idempotent, including committed requests whose responses were lost.
- **Schedule continuity:** derived plans keep the parent's scheduled time. Only an explicit action changes it. Persist it on every save and test through reload, midnight and DST.
- **Timers are state (SF-FPE-003):** every pending timer or animation callback belongs to the account generation. Cancel it at the boundary and re-check the generation inside the callback.
- **Requests are jobs (SF-FPE-003):** build the ID and payload once and retry them byte-identically. Classify "no response / 5xx" as *uncertain*, not failed. Emit outcome events once per record.
- **Revocation is never gated (SF-FPE-003):** a global kill-switch stops collection and opt-in, never opt-out or deletion.
- **Aggregate caps (SF-FPE-003):** test limits on totals, not just on individual items.
- **Rollback test (SF-FPE-003):** run the previous production code against the new schema and data in CI.
- **One save at a time (RQ-001):** an in-flight or unconfirmed save blocks new saves rather than being replaced.
- **Database-level invariants for rollback (RQ-001):** protect lineage with constraints/triggers so old code can't corrupt it.
- **Consistent evidence language:** state exactly where migrations ran (local / preview branch / production) in every document.

## Stop conditions
Production mutation, secret exposure, cross-account exposure, an unsafe migration, an ambiguous deploy target, or creating hosted identities without authorization.

## Evidence outputs
BASELINE, FRICTION_REGISTER, REQUIREMENTS_TRACE, VALIDATION, RELEASE_CANDIDATE, RICC_RECONCILIATION, review response with before/after reproductions, deploy and migration receipts.
