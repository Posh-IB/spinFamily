# Local events · January 5, 2027 preview

Open **Find local events** on Home or **Explore local events** in Activities. No account is required. Times are Eastern. Registration, cancellations, attendance, eligibility and current pricing remain with each organizer.

The December 30 review covers 28 January sessions across seven counties and 24 directory links in eight counties. Boone County has an official library calendar only. Five January 5 sessions are in the snapshot. Programs contains year-round links, classes, passes and calendars regardless of dated inventory. Interests contains the 252 ideas across 18 domains from the November 23 all-ages atlas. Related searches use the broader domain. The presence of an idea does not imply local availability.

The guest shortlist is in memory. Reloading or changing accounts clears picks. Calendar downloads are tentative copies with organizer links. No background updates or registration occur. This feature reads two static catalogs on demand and sends no household data to providers. No location permission, tracking events, household writes, paid placement, booking, live feed, billing change or wheel ranking change is included.

## Refresh the catalog

1. Check the first-party page for each session, including branch, age and grade rules, time zone, explicit price, access, reservation cutoff and closure or cancellation notices. Recheck before release and weekly while active. Record uncertainty as “Check price” or “Check age guidance”. Never infer cost, capacity, partnership, or future dates from a recurrence pattern.
2. Update `assets/local/events.json` in a draft branch. Use a stable unique session ID, provider key, venue in `place`, exact ISO times with Eastern offset, HTTPS organizer URL and a short original note. Set `calendar` to true when only a provider calendar is available. Omit fee if unknown. Use null age for grade-only or unspecified rules. For explicit all-ages listings, [0,17] represents the discovery range. Age filters require overlap with every selected band and never establish eligibility.
3. Topics are zero-based positions in `assets/local/interests.json`. Preserve the order of the 18 domain keys or remap all topic indexes. Do not create sessions from the interest list. Provider calendars remain discoverable even when a session expires.
4. Mark cancellations with `withdrawn`. The catalog hides sessions at the earliest of the registration cutoff, start time or 30 days after review. Save and calendar actions check again immediately. Keep the original review timestamp on unchanged rows. Move the catalog timestamp only after a full review. Use an individual `reviewedAt` for partial updates. Refresh the January inventory before the last listed event on January 27. This requires curation and a reviewed build.
5. Run `node --test tests/local-events.test.cjs` and `node tests/browser-local-events.cjs` with Playwright Chromium. The browser fixture freezes the December snapshot at review time, uses a guest stub for the account module and blocks outside calls. Update the dated assertions alongside future inventory. Optional CHROMIUM_PATH and EVIDENCE_DIR select a browser binary and screenshot folder. Separately verify the built preview, including a keyboard-only run, actual account boundaries and organizer links.

## Release boundaries

This is a draft stacked on PR #34. Production stays on hold. No merge or public release is implied by local checks or a preview build. Continue account isolation, consent and cleanup qualification separately. Route any engineering handoff to AG. No Netlify Agent Runners.
