# Ranked typing database

The only game mode is ranked. Each distinct accepted start counts globally.
Transport retries reuse the same start key. Restart or Try again prepares a new passage; its first accepted keystroke creates a new attempt. An abandoned unfinished attempt is a loss. The server owns all scores
and the lifetime win rate includes pending and abandoned attempts.

## Local verification

Start Docker and run the same commands as CI:

```sh
npm exec --yes --package=supabase@3.6.0 -- supabase db start
npm exec --yes --package=supabase@3.6.0 -- supabase test db
```

Database regression fixtures roll back. Browser fixtures intercept the API only
inside Playwright tests. The actual app never falls back to practice or fake stats.

## Hosting

Use separate rehearsal and production Supabase Free projects when available.
Apply the versioned migrations first; starts are paused and no rule is seeded.
Run `supabase/operations/seed-rules.sql` to install the reviewed passage bank
and select the initial rule while paused. The active rule starts on the first typed character, with a 120-second abandonment limit and 15-second transport grace. The leaderboard uses America/New_York calendar months; only the
current month's active rule is displayed.

Set these server-only variables in the corresponding Vercel project:

- `TYPING_SUPABASE_URL`: the project's HTTPS API URL.
- `TYPING_SUPABASE_SERVICE_KEY`: the project's server-only secret/service key.
- `TYPING_SESSION_SECRET`: independent cryptographically random secret of at least
  32 characters. Keep it stable across deployments; rotation invalidates sessions.

Never use a NEXT_PUBLIC prefix for these credentials or commit them to Git.
Verify the paused state endpoint, run the hosted maintenance scheduling script,
and smoke-test a dedicated rehearsal project before enabling ranked starts.
Use `supabase/operations/enable-ranked.sql` only after approval and verification;
`pause-ranked.sql` stops new starts while existing races can settle.

The UI refreshes stats immediately after accepted starts, verified finishes,
and successful claims, and polls every five seconds when visible. A stale or
unavailable feed is labeled rather than showing fabricated numbers. Maintenance
expires abandoned attempts and removes input batches after seven days; the
compact results and lifetime accounting remain. The server checks session
ownership, same-origin requests, sequence bounds, receipt times, and start
rate limits. These checks deter abuse but cannot prove human input.

## Rule version two

New races require at least 100 WPM and 85% accuracy before rounding. The
fifth migration preserves version-one attempts, copies the hosted passage bank
into version two, and switches the active rule without unpausing starts.
Fresh deployments now seed version three directly. Results show local estimates
immediately, but wins, global totals and claims are server-confirmed.

## Rule version three

Prepare an assigned passage without counting an attempt. The server signs the
assignment and start request ID for the current session. On the first typed
letter, begin the local monotonic timer and pace caret immediately, buffer edits
until the server acknowledges the start, then deliver them within the existing
receipt bounds. A transport retry reuses the signed request ID. The sixth
migration copies version two with zero countdown; historical attempts and
lifetime counters remain, and the active monthly board uses version three.
Incorrect submitted words earn no credit: the pace caret advances by their
target word length and separator, reversing the adjustment if corrected.
