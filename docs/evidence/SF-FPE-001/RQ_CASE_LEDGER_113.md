# SF-FPE-RQ-001 — case ledger, 1:1 with Gideon's Dec 12 IDs (113)

Source: Gideon's PR #34 comment of 2026-12-18 (108 BLOCKED and 5 NOT RUN, ledger for `635ee0e` / deploy `6b1cdbc7…`). RQ-04.27 and RQ-04.28 (the SF-RQ04-01 local failures) are tracked separately and closed locally at `e01352b`.

**No hosted pass carries forward.** Every row needs a hosted run on the current immutable candidate. Historical results stay in Gideon's Dec 12 ledger.

Codes:
- **LC+HR**: passing local coverage exists, but the hosted run is still required.
- **HR**: hosted only.
- **WAIVED**: the founder excluded it from this release.
- **OPTIONAL**: not required.

| ID | Status (Dec 12) | Group | Assertion | Local evidence (passing) | Code | Owner · how to unblock |
|---|---|---|---|---|---|---|
| `RQ-02.02` | BLOCKED | Email confirmation evidence | Confirm A by email | — (Netlify Identity mail; no local equivalent) | HR | Founder: redacted screenshot of the confirmation mail (no address, URL or token) |
| `RQ-02.08` | BLOCKED | QA B registration and switch | Register eligible B | `browser-account-isolation` (4 widths), `browser-account-nav` | LC+HR | Gideon/founder: register B on `hello@spinfamilyapp.com` (H-7) |
| `RQ-02.09` | BLOCKED | Email confirmation evidence | Confirm B by email | — (Netlify Identity mail; no local equivalent) | HR | Founder: redacted screenshot of the confirmation mail (no address, URL or token) |
| `RQ-02.10` | BLOCKED | QA B registration and switch | Sign in as B | `browser-account-isolation` (4 widths), `browser-account-nav` | LC+HR | Gideon/founder: register B on `hello@spinfamilyapp.com` (H-7) |
| `RQ-02.11` | BLOCKED | QA B registration and switch | Verify switch from A to B | `browser-account-isolation` (4 widths), `browser-account-nav` | LC+HR | Gideon/founder: register B on `hello@spinfamilyapp.com` (H-7) |
| `RQ-03.30` | BLOCKED | Positive Plus entitlement | Authorized test Plus can use custom activities | `stripe-entitlement`, `custom-planning`, `release-lifecycle` (Free refused) | WAIVED | Founder Dec 18: this release is qualified Free-only. No Stripe test mode on preview. Plus stays unqualified and must not be claimed. |
| `RQ-04.03` | BLOCKED | Account isolation | Clear guest state on switch | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.04` | BLOCKED | Account isolation | B cannot see A history | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.05` | BLOCKED | Account isolation | B cannot retrieve A plan | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.06` | BLOCKED | Account isolation | B cannot complete A plan | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.07` | BLOCKED | Account isolation | B cannot revise A plan | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.08` | BLOCKED | Account isolation | B cannot copy A plan | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.09` | BLOCKED | Account isolation | B cannot delete A plan | `browser-account-isolation`, `household-boundary`, `plan-revisions-postgres` (isolation) | LC+HR | Gideon: H-7 with A and B |
| `RQ-04.10` | BLOCKED | Delayed response across accounts | Ignore delayed A responses in B | `browser-sf-fpe-003` (GDR-007 generation guard), `browser-account-isolation` | LC+HR | Gideon: throttle, sign out A mid-request, sign in B |
| `RQ-04.13` | BLOCKED | Overlapping saves | Overlapping Keep preserves pending revision | `browser-rq-recovery`, `browser-sf-rq04-01` | LC+HR | Gideon: H-10 |
| `RQ-04.14` | BLOCKED | Overlapping saves | Overlapping Plan B preserves pending save | `browser-rq-recovery`, `browser-sf-rq04-01` | LC+HR | Gideon: H-10 |
| `RQ-04.15` | BLOCKED | Overlapping saves | Overlapping reschedule preserves pending save | `browser-rq-recovery`, `browser-sf-rq04-01` | LC+HR | Gideon: H-10 |
| `RQ-04.16` | BLOCKED | Retry after uncertainty | Repeated confirmation keeps Retry visible and actionable | `browser-sf-rq04-01` (repeat confirm, cancel, copy, .ics, 3× Retry → 1 byte-identical replay) | LC+HR | Gideon: H-9b |
| `RQ-04.17` | BLOCKED | Retry after uncertainty | Retry retains original UUID and payload | `browser-sf-rq04-01` (repeat confirm, cancel, copy, .ics, 3× Retry → 1 byte-identical replay) | LC+HR | Gideon: H-9b |
| `RQ-04.20` | BLOCKED | Committed write and response loss | Prove committed revision followed by response loss | `browser-sf-rq04-01` (fixture commits, then drops response), `plan-revisions-postgres` (idempotent replay) | LC+HR | Gideon: H-9 committed-write method (see note) |
| `RQ-04.21` | BLOCKED | Committed write and response loss | Show uncertainty distinct from rejection | `browser-sf-rq04-01` (fixture commits, then drops response), `plan-revisions-postgres` (idempotent replay) | LC+HR | Gideon: H-9 committed-write method (see note) |
| `RQ-04.22` | BLOCKED | Committed write and response loss | Retry byte-identical request once | `browser-sf-rq04-01` (fixture commits, then drops response), `plan-revisions-postgres` (idempotent replay) | LC+HR | Gideon: H-9 committed-write method (see note) |
| `RQ-04.23` | BLOCKED | Committed write and response loss | Verify one new revision and no duplicate logical plan | `browser-sf-rq04-01` (fixture commits, then drops response), `plan-revisions-postgres` (idempotent replay) | LC+HR | Gideon: H-9 committed-write method (see note) |
| `RQ-04.24` | BLOCKED | Committed write and response loss | Prove pending operation recoverable | `browser-sf-rq04-01` (fixture commits, then drops response), `plan-revisions-postgres` (idempotent replay) | LC+HR | Gideon: H-9 committed-write method (see note) |
| `RQ-04.25` | BLOCKED | Offline recovery | Offline error never claims persistence | `browser-rq-recovery`, `browser-sf-fpe-003` (GDR-008) | LC+HR | Gideon: DevTools Offline before submit; error must not claim it was saved |
| `RQ-04.26` | BLOCKED | Offline recovery | Resume without starting over | `browser-rq-recovery`, `browser-sf-fpe-003` (GDR-008) | LC+HR | Gideon: DevTools Offline before submit; error must not claim it was saved |
| `RQ-05.04` | BLOCKED | Preview analytics and consent | Prove deploy-preview-only scope and safe restoration | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.05` | BLOCKED | Preview analytics and consent | Enable preview collection only | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.06` | BLOCKED | Preview analytics and consent | Record same-SHA variant ID and diff | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.07` | BLOCKED | Preview analytics and consent | Verify production unchanged after activation | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.08` | BLOCKED | Preview analytics and consent | Verify off until explicit consent | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.09` | BLOCKED | Preview analytics and consent | Opt in explicitly | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.10` | BLOCKED | Preview analytics and consent | Perform synthetic planning interactions | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.11` | BLOCKED | Preview analytics and consent | Accept permitted events | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.12` | BLOCKED | Preview analytics and consent | Inspect payloads for personal, child, activity and payment data | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.13` | BLOCKED | Preview analytics and consent | Opt out with server acknowledgement | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.14` | BLOCKED | Preview analytics and consent | Verify associated events deleted | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.15` | BLOCKED | Preview analytics and consent | Opt in again and generate fresh events | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.16` | BLOCKED | Preview analytics and consent | Disable collection on controlled variant | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.17` | BLOCKED | Preview analytics and consent | Refuse new events while disabled | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.18` | BLOCKED | Preview analytics and consent | Refuse new opt-in while disabled | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.19` | BLOCKED | Preview analytics and consent | Allow existing consent revocation while disabled | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.20` | BLOCKED | Preview analytics and consent | Confirm deletion while disabled | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-05.21` | BLOCKED | Preview analytics and consent | Verify full restoration and production analytics off | `gdr009-consent-postgres`, `gdr-consent-postgres`, `product-events-postgres`, `browser-gdr-lifecycle`, `browser-sf-fpe-003` (GDR-009) | LC+HR | Gideon: H-14. Founder re-confirmed Dec 18: preview-only activation, then restore |
| `RQ-07.01` | BLOCKED | Hosted layout at 320 px | Wheel and SPIN accessible | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.02` | BLOCKED | Hosted layout at 320 px | Adjust plan discoverable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.03` | BLOCKED | Hosted layout at 320 px | Navigation usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.04` | BLOCKED | Hosted layout at 320 px | Account controls accessible | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.05` | BLOCKED | Hosted layout at 320 px | Plan results legible | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.06` | BLOCKED | Hosted layout at 320 px | Activity replacement usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.07` | BLOCKED | Hosted layout at 320 px | Tonight’s Plan usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.08` | BLOCKED | Hosted layout at 320 px | Plan B usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.09` | BLOCKED | Hosted layout at 320 px | Reschedule usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.10` | BLOCKED | Hosted layout at 320 px | History and completion usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.11` | BLOCKED | Hosted layout at 320 px | Consent controls accessible | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.12` | BLOCKED | Hosted layout at 320 px | Keyboard order and focus | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.13` | BLOCKED | Hosted layout at 320 px | No horizontal overflow | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.14` | BLOCKED | Hosted layout at 320 px | Touch targets usable | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.15` | BLOCKED | Hosted layout at 320 px | Capture sanitized app screenshot | All 14 browser suites at 320 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 320 on the permalink |
| `RQ-07.16` | BLOCKED | Hosted layout at 390 px | Wheel and SPIN accessible | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.17` | BLOCKED | Hosted layout at 390 px | Adjust plan discoverable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.18` | BLOCKED | Hosted layout at 390 px | Navigation usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.19` | BLOCKED | Hosted layout at 390 px | Account controls accessible | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.20` | BLOCKED | Hosted layout at 390 px | Plan results legible | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.21` | BLOCKED | Hosted layout at 390 px | Activity replacement usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.22` | BLOCKED | Hosted layout at 390 px | Tonight’s Plan usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.23` | BLOCKED | Hosted layout at 390 px | Plan B usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.24` | BLOCKED | Hosted layout at 390 px | Reschedule usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.25` | BLOCKED | Hosted layout at 390 px | History and completion usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.26` | BLOCKED | Hosted layout at 390 px | Consent controls accessible | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.27` | BLOCKED | Hosted layout at 390 px | Keyboard order and focus | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.28` | BLOCKED | Hosted layout at 390 px | No horizontal overflow | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.29` | BLOCKED | Hosted layout at 390 px | Touch targets usable | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.30` | BLOCKED | Hosted layout at 390 px | Capture sanitized app screenshot | All 14 browser suites at 390 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 390 on the permalink |
| `RQ-07.31` | BLOCKED | Hosted layout at 768 px | Wheel and SPIN accessible | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.32` | BLOCKED | Hosted layout at 768 px | Adjust plan discoverable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.33` | BLOCKED | Hosted layout at 768 px | Navigation usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.34` | BLOCKED | Hosted layout at 768 px | Account controls accessible | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.35` | BLOCKED | Hosted layout at 768 px | Plan results legible | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.36` | BLOCKED | Hosted layout at 768 px | Activity replacement usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.37` | BLOCKED | Hosted layout at 768 px | Tonight’s Plan usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.38` | BLOCKED | Hosted layout at 768 px | Plan B usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.39` | BLOCKED | Hosted layout at 768 px | Reschedule usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.40` | BLOCKED | Hosted layout at 768 px | History and completion usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.41` | BLOCKED | Hosted layout at 768 px | Consent controls accessible | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.42` | BLOCKED | Hosted layout at 768 px | Keyboard order and focus | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.43` | BLOCKED | Hosted layout at 768 px | No horizontal overflow | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.44` | BLOCKED | Hosted layout at 768 px | Touch targets usable | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.45` | BLOCKED | Hosted layout at 768 px | Capture sanitized app screenshot | All 14 browser suites at 768 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 768 on the permalink |
| `RQ-07.46` | BLOCKED | Hosted layout at 1440 px | Wheel and SPIN accessible | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.47` | BLOCKED | Hosted layout at 1440 px | Adjust plan discoverable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.48` | BLOCKED | Hosted layout at 1440 px | Navigation usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.49` | BLOCKED | Hosted layout at 1440 px | Account controls accessible | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.50` | BLOCKED | Hosted layout at 1440 px | Plan results legible | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.51` | BLOCKED | Hosted layout at 1440 px | Activity replacement usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.52` | BLOCKED | Hosted layout at 1440 px | Tonight’s Plan usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.53` | BLOCKED | Hosted layout at 1440 px | Plan B usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.54` | BLOCKED | Hosted layout at 1440 px | Reschedule usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.55` | BLOCKED | Hosted layout at 1440 px | History and completion usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.56` | BLOCKED | Hosted layout at 1440 px | Consent controls accessible | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.57` | BLOCKED | Hosted layout at 1440 px | Keyboard order and focus | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.58` | BLOCKED | Hosted layout at 1440 px | No horizontal overflow | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.59` | BLOCKED | Hosted layout at 1440 px | Touch targets usable | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-07.60` | BLOCKED | Hosted layout at 1440 px | Capture sanitized app screenshot | All 14 browser suites at 1440 px; `qa-screenshots/` (local) | LC+HR | Gideon: DevTools device width 1440 on the permalink |
| `RQ-08.01` | BLOCKED | Synthetic cleanup for QA A | Delete only newly created identity | `account-deletion` boundary tests | LC+HR | Gideon: H-15, only after A/B isolation passes |
| `RQ-08.02` | BLOCKED | Synthetic cleanup for QA A | Verify household data gone | `account-deletion` boundary tests | LC+HR | Gideon: H-15, only after A/B isolation passes |
| `RQ-08.03` | BLOCKED | Synthetic cleanup for QA A | Verify Identity record gone | `account-deletion` boundary tests | LC+HR | Gideon: H-15, only after A/B isolation passes |
| `RQ-08.04` | BLOCKED | Synthetic cleanup for QA A | Verify authentication refused after deletion | `account-deletion` boundary tests | LC+HR | Gideon: H-15, only after A/B isolation passes |
| `RQ-02.12` | NOT RUN | Optional OAuth | Optional synthetic OAuth login | — | OPTIONAL | Not required for this release unless the founder enables OAuth |
| `RQ-08.05` | NOT RUN | Synthetic cleanup for QA B | Delete only newly created identity | `account-deletion` boundary tests | LC+HR | Gideon: H-15 for B |
| `RQ-08.06` | NOT RUN | Synthetic cleanup for QA B | Verify household data gone | `account-deletion` boundary tests | LC+HR | Gideon: H-15 for B |
| `RQ-08.07` | NOT RUN | Synthetic cleanup for QA B | Verify Identity record gone | `account-deletion` boundary tests | LC+HR | Gideon: H-15 for B |
| `RQ-08.08` | NOT RUN | Synthetic cleanup for QA B | Verify authentication refused after deletion | `account-deletion` boundary tests | LC+HR | Gideon: H-15 for B |

**Totals:** HR 2 · LC+HR 109 · OPTIONAL 1 · WAIVED 1 · total 113.

## Committed-write method for RQ-04.20…24 (answers Gideon: "Going offline before submission cannot prove that")

1. In DevTools, set the network to a custom profile with about 3 s latency, so there is a window between the request leaving and the response arriving.
2. Confirm **Use Plan B**. As soon as the request shows *pending* in the Network panel, switch to **Offline**. The request has already left, so the server commits it, but the response is lost.
3. Before tapping Retry, prove the write committed. In a second tab signed in as A (still online), call `fetch('/api/household/plans').then(r=>r.json())` and check that the new revision ID exists. Alternatively, run a read-only `SELECT count(*) FROM saved_plans WHERE client_plan_id='<id>'` on the preview DB branch. Record the ID.
4. Go back online in tab 1 and tap Retry, three times quickly. The Network panel should show one replay whose request body is byte-identical to the lost one (compare the payload). Status shows the save was confirmed.
5. Re-run the GET or the count: still exactly one row for that ID, and one logical plan.
