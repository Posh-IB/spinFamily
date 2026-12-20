# SF-FPE-001 — Baseline (M0)

Recorded 2026-12-09 by Claude Code. Synthetic, local evidence only. No production system was written to.

## Source and lineage

| Item | Value | How verified |
|---|---|---|
| Repository | `Posh-IB/spinFamily` (public) | `git remote -v` |
| `origin/main` HEAD | `ac0ea2e4be44041c40613f6b67b51bf0aa2d5744` (2026-11-26, PR #30 squash) | `git ls-remote`, `git rev-parse` |
| Production deploy commit | `ac0ea2e…` — deploy `6b08455d…`, context `production`, `database_branch_id: production`, no pending migrations | Netlify API (read-only) |
| Working tree at start | clean, fresh shallow clone | `git status` |
| Candidate branch | `feature/sf-fpe-001-friction-first`, branched from `ac0ea2e` | — |

The historical SHA in the handoff and the actual remote HEAD are the same. There is no divergence to reconcile.

### Integration lineage (PR state from the GitHub REST API)

| PR | Target | State | In `main`? | Treatment in candidate |
|---|---|---|---|---|
| #20 Product intelligence v1 | main | closed, **not merged** | no | superseded by #22 |
| #22 Analytics recovery | main | **open draft**, base predates #24/#26/#30 | no | analytics files ported forward (see VALIDATION §FPE-005); branch not merged |
| #24 Account deletion + nickname hint | main | merged 2026-11-09 | yes | preserved; deletion cascade re-tested with new tables |
| #26 Plus $7/$75 Rootlayer pricing | main | merged 2026-11-23 | yes | preserved; pricing test passes |
| #27 Show Plus $7/$75 | main | closed, **not merged** (superseded by #26) | no | none needed |
| #28 Pilot Operations | `landing` | merged | separate site | untouched |
| #30 Account panel dismissal | main | merged 2026-11-26 (= HEAD) | yes | preserved; `browser-account-nav` passes |
| #32 Production form-intake guard | `landing` | merged | separate site | untouched (different Netlify site) |
| #33 Recreation partner page | `landing` | merged | separate site | untouched |

`spinfamily-app` (app.spinfamilyapp.com) and `spinfamily-landing` (spinfamilyapp.com) are separate Netlify sites. This order changes the app site only.

## Architecture (as found)

- **Client:** one `index.html` (inline CSS + vanilla JS: wheel, catalog, two-hour planner, history UI) and `src/plus-client.js`, which esbuild bundles to `dist/assets/plus-client.js` (Netlify Identity, account panel, billing, history API, family profiles, Plus suggestions).
- **Server:** Netlify Functions (`netlify/functions/*.mjs`), Netlify Identity, Netlify Database (PostgreSQL) with ordered SQL migrations, Stripe (sandbox credentials loaded; live use requires `SPINFAMILY_ENABLE_PRODUCTION_BILLING`).
- **Plan persistence:** `saved_plans` (per household, `client_plan_id` UUID, JSONB `plan_data`). The v1 contract only accepts plans that total exactly 120 minutes and include the landed category.
- **Recommendation:** a public deterministic scheduler in `index.html`. Plus "private suggestions" call an external engine that is blocked in production.
- **Access controls:** non-production deploys require Netlify SSO team login. Deploy previews get their own database branch. Identity is per site (shared by previews), so no hosted sign-ups were attempted.

## Baseline commands (this environment)

| Command | Result |
|---|---|
| `npm ci --ignore-scripts` | exit 0 |
| `npm test` (no DB) | 66 tests: 63 pass, 0 fail, 3 skipped (need `DATABASE_TEST_URL`) |
| `npm test` with disposable local PostgreSQL 16 | 66/66 pass |
| `npm run build` | exit 0 |
| 7 browser suites (`tests/browser-*.cjs`, system Chrome 158) | all pass |

Environment notes: Playwright's Chromium download was blocked by the sandbox network policy, so the system Chrome was used through a local preload (`executablePath`). Google Fonts are unreachable here, so pages render with the fallback font; this is recorded as an environmental console error in both the baseline and the candidate.

## Baseline friction measurements (synthetic, guest, 780–900 px tall viewport)

| Width | SPIN TONIGHT top (px) | Visible without scrolling | Words before SPIN |
|---|---|---|---|
| 320 | 1120 | no | 78 |
| 390 | 1086 | no | 78 |
| 768 | 730 | no | 78 |
| 1440 | 740 | yes | 58 |

Raw data: `metrics-baseline.json`. Screenshots: `screenshots/before-*.webp`.

## Assumptions

- Plus pricing in source is $7/month and $75/year (`index.html`, the pricing test, and `docs/finance/…20261123.md`). It was not changed.
- The curated catalog has no prices, ages or venue data. The engine only adds cost/setting/energy metadata that follows from the activity itself, and marks everything else unknown.
