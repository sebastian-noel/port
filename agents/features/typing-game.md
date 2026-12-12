# Typing challenge

Confirmed: a no-login game near the bottom of home, passages of up to 25 words with lowercase letters and no punctuation, a smooth 100 WPM ghost cursor, a 100 WPM and 85% accuracy win threshold, shared live attempts/wins/losses, a monthly top-10 winners-only arcade leaderboard with two-letter initials, abuse prevention, Sebastian's keyboard sounds, and comfortable mobile play. Hosting and services must stay at $0.

Sebastian confirmed on December 11 that every accepted race is ranked. No practice mode, separate ranked button, or uncounted fallback. When the backend is unavailable, starts are disabled and the last known statistics are labeled stale. Space and Tab then Enter retain their existing behavior.

## Experience

Title the challenge “Speed Type Test.” Ask “Can you beat me in a typing speed test?” and identify the 100 WPM ghost as Sebastian’s average typing speed. Keep the passage large and centered on a solid background. The heading explains that 100 WPM is Sebastian’s average and that matching it with at least 85% accuracy wins. Omit the elapsed timer and passage length. Start timing and the pace caret on the first typed letter, without a countdown. Outline the input only when focused. Place global stats to the left and monthly leaderboard to the right on desktop. Clearly label lifetime counters as global and separate the leaderboard visually. Show a plain Start typing instruction with the pace legend on the left and a desktop-only Tab + Enter restart hint on the right, directly above the passage. Align the leaderboard month with its heading. Use readable responsive text that wraps naturally and scrolls line by line. A verified win triggers a brief blue and coral tile burst, disabled for reduced motion. Time the attempt internally for the score and the ghost. Add sound controls once the recordings are available. Explain ranked rules when ranked play ships.

Place the challenge directly below Featured Experiences, above the footer. Use a centered passage with a compact leaderboard on the right when there is enough room and below on narrower screens. Show an honest coming-soon state until ranked data exists. Put three lowercase key rows and a spacebar below the desktop passage. Use flat keycaps that light up as they are pressed. Phones use the native keyboard.

Overlay WPM and accuracy on the dimmed, blurred completed passage without reflowing the layout. Keep Restart/Try again in the same header slot, next to the desktop keyboard shortcut. The local passage bank lives in `app/_content/typing-passages.ts`. Each entry has a stable ID and uses up to 25 lowercase words from public portfolio facts. Spell out short numbers and preserve the distinction between Sebastian's contributions and his team's results.

After a test, immediately show estimated WPM and accuracy over the passage with a disabled Try again while verifying. Reconcile with the authoritative result, then enable Try again. Only a verified win triggers the celebration. A leaderboard qualification prompt is a separate step; declining initials does not change the win/loss result.

## Proposed ranked rules

| Setting | Current rule or proposal | Reason |
| --- | --- | --- |
| Length, confirmed | Up to 25 words from one or more sentences | Keep the passage-completion format and the 100 WPM pacer |
| Format, interpreted | Finish the assigned passage; measure elapsed time | Replaces the earlier fixed 30-second proposal |
| Text, confirmed | Lowercase letters and spaces; no punctuation or numeric digits | Normalize passages before display; case and punctuation are not challenges |
| Start | First typed letter on a server-prepared passage | Clear counted attempt and fixed timing |
| Threshold | Unrounded verified WPM at least 100 | Require visitors to match or exceed the 100 WPM pace |
| Completion | Advance on Space after at least one letter, including an incorrect or incomplete word. Ignore Space on an empty word. End after the last word is correct or submitted with Space. | All assigned word positions are traversed. Correct words earn speed credit. |
| Accuracy | Unrounded accuracy at least 85% | Sebastian confirmed both thresholds |
| Errors | Backspace/correction supported. Incorrect and incomplete words earn zero WPM credit. | Previous errors still affect accuracy and corrections cost time. |
| Pause | No pause in ranked mode | Elapsed time includes hesitation and correction |
| Abandonment limit, proposed | 120 seconds from the scheduled start, plus bounded submission grace | A timeout for cleanup, not a target test duration |
| Leaderboard, confirmed | Best 10 verified submitted wins in the calendar month | Scores below 100 WPM or 85% accuracy never qualify, even when fewer than ten entries exist |

Once public scores exist, changing passage rules, normalization, or scoring creates a new rule version. Each month's board is also separated by rule version; plan rule changes at a month boundary where possible. The same rules apply on desktop and mobile. Curate original or licensed passages of comparable vocabulary/difficulty and record passage ID, word count, and character count. Check normalized word count after preparing each passage. Character counts can still differ across passages of up to 25 words, so use the same character-based WPM formula for every result.

## Scoring proposal

Use five characters as one standardized word. Only exact-match words earn credit, with one separator credited after a matching word except at the end of the passage:

`WPM = (credited characters / 5) × (60 / elapsed seconds)`

Normalize case and ignore punctuation. Use one space per submitted word. Ignore leading and consecutive spaces so empty words cannot advance the race. A trailing Space can submit the last word but does not earn speed credit. Error correction consumes time. The server-side version should replay the same input rules before it credits a result.

Ranked timing proposal: measure from the first typed letter to the final accepted input that completes the passage, excluding bounded network transport delay. The server validates elapsed-time claims against its own timestamps and checkpoint arrivals; it never trusts a submitted WPM. Client timing remains forgeable, so plausibility checks are deterrence rather than proof of human typing.

Example: 150 credited characters in 18 seconds gives exactly 100 WPM and wins if accuracy is at least 85%. Compare both unrounded ratios.

Accuracy is proposed as correct scored character insertions divided by all scored character insertions, including mistakes later corrected. Ignore case/punctuation differences consistently; normalized-away characters earn neither speed credit nor an accuracy penalty. Deletions do not reset letter-error history. Composition events need normalization so mobile input is not counted twice. The final corrected passage can be fully correct while historical typing accuracy is below 100%.

This is inspired by a typing-test convention, not a promise of identical Monkeytype scoring. Sebastian's benchmark should be retested using the new passage format. An incomplete passage cannot submit a partial score to the leaderboard; it becomes a loss on abandonment/timeout.

## Live 100 WPM ghost cursor

Show a distinct vertical line advancing through the same passage at the 100 WPM benchmark. Use the same elapsed clock as scoring, the same five-character word unit as scoring, and the normalized passage including spaces. The proposed cursor position is the elapsed seconds multiplied by `100 × 5 / 60` characters per second, capped at the end of the passage. Derive the position locally and interpolate between characters on the same line. Move to the next line at a wrap. Under reduced motion, update the cursor one character at a time.

Compare the player’s correctly entered prefix with the pace position and show “Ahead of pace,” “On pace,” or “Behind pace.” Keep the ghost and player cursors distinguishable without relying on color, including on wrapped lines and with reduced motion. The ghost never moves focus or scrolls the passage away from the active input. The server verifies the final outcome.

## Attempt outcomes and public statistics

- One server-accepted first-key start creates one counted attempt, even if the visitor then leaves; preparation alone never counts.
- A completed, valid test at or above the threshold is a win. A completed test below it is a loss. Confirmed fraud counts as a loss, including when it is found after a win was recorded.
- A started but unfinished test becomes a loss on explicit abandonment or server expiration. Closing the page cannot erase it.
- Rejected start requests, pre-start loading, and failed pre-start checks are not started attempts.
- During play, the attempt is pending rather than prematurely called a win or loss.
- Display lifetime total attempts, wins, and win rate. Wins divided by every accepted start, including pending attempts, is the global win rate. Losses and pending are maintained server-side. These totals persist across leaderboard resets. The backend plan defines the formulas and timing.
- Sound settings, local photo interactions, and other reversible preferences can update optimistically. Global results and ranks wait for server confirmation.

The final user-facing rules must explain what “started” means and that a ranked timer continues if the tab loses focus. Brief focus loss alone is not proof of cheating; returning before the deadline should resume the same timed attempt.

## Leaderboard

Use a compact table: rank, two-letter initials, WPM. Accuracy may appear as a secondary detail if the layout supports it. Arcade styling can come from numerals, aligned rows, and accent highlights; avoid a large unrelated retro UI theme.

- Evaluate qualification only after a verified win of at least 100 WPM and 85% accuracy. A 99.9 WPM result or an accuracy below 85% cannot enter an empty board. A win still needs a top-10 position to prompt for initials.
- Only a currently qualifying result opens the initials step. Accept exactly two Latin letters, normalize to uppercase, validate on the server, and render as plain text.
- Provide a native two-character input on mobile; do not require a joystick-style letter selector.
- Recheck rank atomically when initials are submitted. If someone else displaced the score, explain briefly and keep the result; do not promise a reserved slot.
- Proposed tie order: exact WPM descending, accuracy descending, completion time ascending, then stable attempt ID.
- Duplicate initials are allowed. Initials are not identities. Proposed first version permits multiple scores from the same person because the brief asks for the top ten attempts; preventing this reliably would require stronger identity than a no-login game provides.
- Empty slots stay empty. Do not add fake scores or seed an unplayed “SN 100” entry; the 100 WPM benchmark is displayed separately.
- Claims use a short-lived, attempt-bound authorization and one successful claim per attempt. Retries must return the same result rather than create duplicate entries.

### Monthly reset

The current leaderboard resets every calendar month. Proposed boundary: midnight on the first in `America/New_York`; timezone remains open for confirmation. Show the current month next to the board. Use month-scoped records rather than deleting scores in place: the new month's board starts empty, while compact archived monthly results can remain available to the owner within the storage budget.

Proposed assignment: the server-validated completion time determines the month. A test spanning midnight belongs to the month it finishes. A delayed initials claim remains bound to that original month and cannot become a new-month score. Lifetime counters continue. See the backend plan for rollover, clock, and late-claim handling.

## Mobile input

Use a real, labeled input/textarea with a normal focus path. Open/focus it directly in the user's Start gesture, before awaiting network work, so mobile browsers can open their keyboard. Keep it focused while the first-key start is acknowledged. Use `beforeinput`, `input`, and composition handling; desktop `keydown` alone will not cover software keyboards.

Request autocorrect, autocapitalization, spellcheck, and autocomplete off, while acknowledging these settings are not fully enforceable on every keyboard. Distinguish a known paste/drop operation from legitimate composition or replacement input. Do not reject every multi-character input event as cheating. A successful composition should score once and should not play a burst of one sound per inserted character.

Keep prompt lines and input visible as the viewport changes. Use readable input text, safe-area spacing, dynamic viewport sizing, and explicit re-focus controls. Avoid layout jumps when the keyboard opens. Test iOS Safari and Android Chrome with native keyboards, backspace, autocorrection behavior, composition, rotation, and a background/foreground cycle.

Paste, drag/drop insertion, and identifiable auto-fill of the ranked response are disallowed. Offer clear feedback rather than breaking focus. No browser-only method can prove which physical device produced text; the backend documents the limits of abuse detection.

## Keyboard audio

- Use Sebastian's recordings grouped into letters, spacebar, enter, and backspace, with several samples per group.
- Choose randomly within the appropriate group on each relevant press/input event, ideally avoiding an immediate repeat. Cap simultaneous voices and normalize levels so fast typing remains pleasant.
- Defer audio until Sebastian supplies the recordings. Then default keyboard sounds to on, with a clear toggle and volume control. Remember the preference locally.
- Load/decode samples on demand and create/resume the audio context after a user gesture. Audio failure never blocks input or scoring.
- Use low-latency buffered playback. No sound plays during the hero introduction or merely from visiting a page.
- Only capture input within the active game. Never listen to unrelated page text or admin credentials.
- Map mobile input operations to available samples without requiring physical key codes. Enter can accompany the actual game Start/retry or initials-submit action; it need not insert a newline into a single-line word test. Do not let Enter submit a running test early.

## Game states to design

Ready, preparing, running, verifying/retrying result, won, lost, initials entry, rank changed, rate limited, stale live data, and unavailable service. Before a counted start, an unavailable backend leaves an honest unavailable state; there is no separate practice mode.

See [backend](../engineering/game-backend.md) for persistence and validation and [roadmap](../planning/roadmap.md) for acceptance tests.

The pace caret jumps forward by the uncredited target word and separator when the visitor submits an incorrect word, and adjusts back if the word is corrected.
