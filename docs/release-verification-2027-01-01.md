# SpinFamily saved sign-in verification

January 1, 2027 · [Production app](https://app.spinfamilyapp.com/) · Release `2a9c3495cc72539967da04a4bb696603bea61080`

- [x] **Android — PASS.** The founder confirmed that SpinFamily stayed signed in after a full restart of a physical Samsung phone.
- [ ] **iPhone — Pending.** Verify saved sign-in after a full restart on a physical iPhone.

The Samsung result covers session persistence across a device restart. The 30-day cutoff and renewal were tested separately with automated tests. Browser profile tests passed in both Chromium and WebKit.
