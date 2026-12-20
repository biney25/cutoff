# What we tested

The checks below used fictional bookings between December 17 and 20, 2026. They describe this development machine and connection. Nobody was asked to share a real booking, and no airline, driver or hotel was contacted.

## 20 December release checks

On Windows with Node 24.22.1 and Chrome, lint and both builds passed. We ran 37 Node tests, 27 full-app browser journeys and 10 [hosted checks](../tests/hosted/demo.spec.ts). The hosted tests load all 12 static routes, check a station pickup, exercise the deadline change at 320, 390, 810 and 1440 CSS pixels, interrupt the Cedar download and retry. The first accessibility scan found low contrast on the dark ticket. The corrected ticket passed the repeat scans at 390 and 1440 pixels.

We also checked that 7 PM and 19:00 resolve to the same clock, and that waiting time does not move the checked deadline. These automated checks did not repeat the phone study. To run the static tests, use `npm run build:hosted` followed by `npm run test:hosted`. Run `npm run build` afterward to restore the full local build.

## Reproduce the main checks

Use [the setup instructions](../README.md#run-it-locally) first. `npm run check` runs ESLint, TypeScript, the production build, Node tests and Playwright. `npm run prove` runs the Cedar Analysis proofs separately and needs Rust and cvc5. The default browser run starts an isolated server on port 4186 with a new PostgreSQL directory and Meta disabled. It shuts down its database on completion. Use a normal OS user. The API tests and browser server each choose an available local database port.

| Area               | Evidence                                                                                                                                                                                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decision rules     | [Domain tests](../tests/domain.test.ts) cover fog calculations, adjusted rides, independent routes, strict equality, ties, date rollover, DST gaps and folds, changed obligations and reports.                                                                                                                    |
| Input              | [Evidence tests](../tests/evidence.test.ts) cover unsupported wording, negation, wrong dates, corrected arrivals such as “19:30 instead of 17:15”, borrowed source text, unsupported audio, route selection and the two distinct change clauses.                                                                  |
| Private operations | [API tests](../tests/api.test.ts) use PostgreSQL and the Cedar engine. They cover concurrent writes, replay, stale acceptance, expired links, revocation, deletion, account recovery, invalid requests and throttling.                                                                                            |
| Browser journeys   | [Journey tests](../tests/browser/journeys.spec.ts) verify a signed-out message, private save, independent browser profiles, an unauthorized third profile and the corrected report. [Recovery tests](../tests/browser/recovery.spec.ts) cover lost responses, access loss, stale edits, offline use and re-entry. |
| Presentation       | [Responsive tests](../tests/browser/view.spec.ts), [motion tests](../tests/browser/story.spec.ts) and [continuity tests](../tests/browser/continuity.spec.ts) exercise phones, tablets, laptops, keyboard, touch, reduced motion and a short viewport. Selected states run axe checks.                            |

A clean Windows installation passed type and lint checks, the production build, 22 logic and API tests and the original 24 Chrome tests. The [additional re-entry tests](../tests/browser/reentry.spec.ts) cover replacing a recovery key, clearing a second tab on sign-out, reopening the saved trip and reaching the draft by keyboard at 640 × 360 CSS pixels with a 2× device scale. They exposed duplicate top-level headings in the comparison view. The fix keeps one main heading per page and keeps the private trip name and username out of browser titles.

**On Windows on 18 December, all 26 browser tests passed in both Chrome and Edge on the revised build.** The public route matrix used 320, 390, 810 and 1440 CSS pixels. Motion also ran at 1024 × 640 and 1280 × 720. One early test caught a one-pixel overflow as the travel wallet rotated. A separate reflow problem cut off a phone draft. Both were fixed and checked again. Automated scans and viewport emulation leave real-device and assistive-technology testing open.

## Linux and continuous integration

On 19 December 2026 the updated build ran on Linux x64 with Node 22 under a normal user account. Lint, the type check, the production build, the hosted build and all 30 Node tests passed, including the PostgreSQL and Cedar API tests, the Verified Permissions tests and the Bedrock tests. [GitHub Actions](../.github/workflows/ci.yml) repeats those checks on every push to `main` and every pull request.

The browser journeys ran against headless Chromium on a two-core Linux machine, on a fresh clone of the final build. In one full run, 24 of 26 passed, including checks that the Delhi example makes no API requests and that the WhatsApp and email links carry the edited draft. The two failures timed out waiting for the account dialog after Argon2 password hashing, which can take longer on that machine than the 8-second UI limit. Run again on their own, both passed. The unmodified original code failed the same two tests the same way there. A third test with the same step flickers on both: in alternating runs, the original failed 3 of 4 times and the updated build 1 of 4. An earlier full run of the updated build passed all 26. For this reason the browser job runs in CI only on request.

On 19 December, seven API tests initially failed in setup on Windows because the OS refused the fixed database port. After switching the embedded database to an OS-assigned loopback port, all 34 Node tests passed. We also opened the same temporary database twice with the limited runtime role. The new tests include same-line station pickups, ambiguous and superseded arrival times, a Bedrock configuration check and the policy setup preview.

## Proofs and Verified Permissions

On 19 December 2026 the [Cedar Analysis proofs](../tools/cedar-proofs/src/main.rs) ran against the shipped policies with Cedar 4.16.0 and cedar-policy-symcc 0.10.0. All 12 results held across the 14 request shapes in the schema: nine properties, the absence of evaluation errors, reachability of every trip action, and a mutation that removes the report revision check, which the prover caught with a counterexample. The official cvc5 binary could not be downloaded in that Linux environment, so the solver ran through cvc5 1.3.1's own Python bindings behind a small command adapter. [CI](../.github/workflows/ci.yml) runs the same proofs with the official cvc5 1.3.1 release. Replacing the solver with a program that always fails turns all 12 results into failures, so a missing solver cannot pass silently. A separate Windows run with the official cvc5 1.3.1 binary completed 242 checks with zero failures. [The proof job also passed on GitHub](https://github.com/biney25/cutoff/actions/runs/50505485134/job/155837961470).

[The Verified Permissions tests](../tests/avp.test.ts) check that the namespaced bundle validates strictly and that it decides like the local rules across 4,000 generated trip states, with both outcomes well represented. A separate run with Cedar 4.7.0 validated the bundle without errors or warnings and matched all 4,000 local decisions. A test with an unreachable endpoint confirms the preview reports _unavailable_ without throwing. No call to a live AWS account was made.

## What happened at the write boundary

In the recorded run, the owner changed **before 17:00** to **before 16:55**. The companion's earlier acknowledgment was retained in history. These are shortened test references. The denial and the read-only preview are different requests.

| Attempt                                         | Observed result                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| Report using trip v8 after the correction to v9 | 409, `postgres_revision`, request `7ef0d94b`. The version check failed.              |
| Report using v9 without renewed acceptance      | 403, `acknowledgment`, request `d3e38bee`. Cedar denied it. The trip stayed at v9.   |
| Companion accepted the new task                 | v10. A separate read-only check of the same policy showed Allow.                     |
| Companion confirmed the fictional request       | Operation `d4031a64` committed v11. The owner's reload returned v11 with one report. |

A separate integration test posts the same operation twice concurrently. One response is a replay and the history has a single entry. A browser test drops the response **after** the server commits and checks that the client reads the receipt without creating the trip again. The recording and the automated concurrency test are distinct runs.

## Local responsiveness

Windows x64, Ryzen 5 5600H, Node 24.22.1, local PostgreSQL 18.7, five runtime connections. `npm run test:capacity` uses an isolated loopback HTTP service and a temporary database on an available port. It checks the role-visible data on every request. Two trips are shared, the remaining trips are solo. The synthetic setup clock advances once between signup batches. No remote target or model request is used.

Fresh database and service startup took 11.12 seconds. The table covers authorized trip reads in concurrent batches. One first batch precedes each warm series. The 95th percentile uses the nearest rank.

| Sessions | Trips | First batch max | Warm reads |   Median |      p95 |      Max |
| -------: | ----: | --------------: | ---------: | -------: | -------: | -------: |
|        5 |     3 |        102.7 ms |        100 |  28.3 ms |  40.0 ms | 285.0 ms |
|       25 |    23 |        138.7 ms |        125 | 100.4 ms | 131.9 ms | 151.3 ms |
|      100 |    98 |        517.3 ms |        300 | 427.5 ms | 610.2 ms | 644.4 ms |

In one clean Chrome context the signed-out example displayed its deadline and sample-message button in 332 ms on the first navigation, then 109, 110, 97 and 98 ms. A separate run measured 344, 126, 95, 95 and 108 ms. Timing starts with navigation on an already running local service. An automatic companion refresh took about 16 seconds from the start of the owner’s preview. These tests do not measure Internet traffic or guarantee throughput.

## Live Meta tests

The [24 synthetic cases](../tests/cases.ts) have independently written expected fields. The [benchmark](../scripts/muse-benchmark.ts) sends each case to Ember and Spark with minimal reasoning effort. It tests only the designated fields per case, plus source availability and specific unsupported-time flags. The adapter makes one non-streamed call per attempt. Durations include the network and adapter, excluding browser rendering. Medians and maxima are for returned results. Timeouts are counted separately.

| Format           | Model     | Returned | Matched all designated fields | Timeouts |  Median | Max returned |
| ---------------- | --------- | -------: | ----------------------------: | -------: | ------: | -----------: |
| Initial          | Ember 1.1 |    24/24 |                         21/24 |        0 | 1.816 s |      3.236 s |
| Initial          | Spark 1.3 |     8/24 |                          5/24 |       16 | 4.732 s |      6.800 s |
| Numbered clauses | Ember 1.1 |    24/24 |                         23/24 |        0 | 1.628 s |      2.685 s |
| Numbered clauses | Spark 1.3 |    23/24 |                         23/24 |        1 | 3.883 s |      6.931 s |

The revised format asks for clause numbers instead of long model-written extracts. Ember missed the expected pickup mode on `mode-moving`. That family routes to Spark. Spark timed out on `operator-vague` after 7.011 seconds. Neither run triggered the benchmark's limited unsupported-time flags. This is a small field-level check. It does not measure full text understanding or prove the absence of errors.

With an explicitly funded key configured, `node --import tsx scripts/muse-benchmark.ts --live` makes **48 paid requests**. Append a case ID to limit it to two requests. Only the current format is shipped. This command is excluded from automated tests. After these runs, the arrival instruction was widened from flight arrivals to flight or train arrivals. That wording has not been benchmarked again.

In a separate live browser check, Spark returned two booking suggestions in 3.577 seconds. Wonder 1.0 returned a time difference in 4.897 seconds for two contradictory pickup clauses. The test verified the actual outgoing clauses and zero trip or account writes. The app refused to resolve the conflict automatically.

### Voice and recovery

Nine short, synthetic 16 kHz mono WAV clips used English, Hindi and mixed speech, three per group with one noisy clip each. All nine returned, with a median of 1.889 seconds and a maximum of 3.210 seconds. A simple check looked for expected time and negation markers. Six of nine passed that limited check. The noisy Hindi example missed both six and the negation. One mixed example missed seven and another missed six. This is not a human speech accuracy measurement.

A separate development recording used a synthetic microphone with actual Meta calls. Speech returned in 3.271 seconds and Ember proposed 19:00 in 1.884 seconds. The transcript contained the time but the sentence order was awkward. The traveler can edit it before interpretation. The recording is edited and narrated.

A fresh browser profile was denied microphone permission. Typing remained available. In two controlled network tests the browser held an outgoing request while the traveler corrected the time, then held another beyond the client timeout. Both preserved the typed correction. These are induced delays, separate from the live provider timeouts above.

## Hosted demo and Bedrock

On 20 December, we rechecked the [public guest site](https://cutoff.amplify.app/) at a 390-pixel viewport in Chrome. The Delhi example switched between fixed and flight-adjusted pickup. At the [direct handoff URL](https://cutoff.amplify.app/sample?handoff=1), changing the deadline to 16:55 blocked reporting until renewed acceptance. Logging a practice request blocked a second report. The [editable check](https://cutoff.amplify.app/check) produced a draft after the 20-minute exit allowance and 80-minute miss. [Captured screens](figures/README.md) show the results.

The hosted build (`npm run build:hosted`) was served as plain static files with the security headers from [customHttp.yml](../customHttp.yml) and no server behind it. A second run used a strict static host with no fallback at all: `/`, `/sample`, `/check`, `/help`, `/privacy`, `/trips` and `/sign-in` each loaded directly, because every route has its own copy of the page. In Chrome, `/`, `/sample` and `/check` loaded with no console errors and no Content Security Policy violations. The full temporary check ran from typing the update to the draft: it found 19:00, showed _80 min late_ and filled the WhatsApp link. `/trips` showed _Available in the local version_. CI builds the hosted version on every push to `main` and every pull request. On 19 December the live deployment at https://cutoff.amplify.app, on the newer AWS Amplify, loaded `/`, `/sample` and `/check` directly in a signed-out browser. That console does not apply `customHttp.yml`, as [AWS setup](AWS-SETUP.md) explains.

[The Bedrock tests](../tests/bedrock.test.ts) inject responses and inspect requests. They check model selection, the required tool, temperature zero, error handling, invalid replies and the shared checks on arrival proposals. The adapter rejects the unsupported direct Nova 2 Lite configuration in Mumbai and does not choose a cross-region profile automatically. A local worker startup check with no model and then with the unsupported Mumbai configuration reported text off in both cases. No live Bedrock request or accuracy measurement was made.

## User check and open questions

On 19 December 2026, [five people](USER-TEST.md) compared reading a fictional confirmation alone with using Cutoff on a phone. Reading alone, 1 of 5 named the 17:00 change deadline. With Cutoff, 5 of 5 did, though it took longer: a median of 74 seconds against 42. The sample is small and non-random, and round A always ran first. No time-saved, money-saved, human comprehension or production capacity claim follows from these results. The local build has no hosted identity, provider approval channel, cloud failover or verified third-party data deletion guarantee.
