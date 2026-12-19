# Cutoff · The deadline before the delay

**[Try the hosted demo](https://cutoff.amplify.app)** (no sign-up) · **[Watch the demo video (under 3 minutes)](https://www.youtube.com/watch?v=VIDEO_ID)**

**132 minutes until landing. 12 minutes to act.** At 16:48 in Delhi, winter fog moves a traveler’s expected landing to 19:00. Their fixed ride is at 18:00. Buried in the confirmation is a more urgent line.

> Request a pickup change before 17:00.

With 20 minutes to get out of the terminal, the traveler expects to reach the pickup point at 19:20. They can ask for a change now. Cutoff shows the arithmetic, the exact clause and an editable request before it asks them to create an account. The request opens in WhatsApp or email with one tap, and the traveler still picks who receives it.

## Who it is for

Anyone travelling through North India in winter. The DGCA treats 10 December to 10 February as the official fog season for flights. On one Monday in December 2025, Delhi airport recorded more than 800 delays and over 220 cancellations. On one day the Delhi Division of Indian Railways reported more than 50 trains running up to six hours late. Cutoff works on any arrival time, so a late train is handled the same way as a late flight. Sources are linked in the [README](../README.md#why-it-matters).

![The landing estimate and pickup deadline in the signed-out example](screens/sample.webp)

## When the answer changes

The same printed time means something different if a ride follows the flight. In that case Cutoff asks for the adjusted meeting time. A hotel still fits at 20:10 only if an independent ride is possible. A walking tour with just a starting time stays unresolved.

![A flight-adjusted pickup leads to a question about the meeting time](screens/adjust.webp)

In a saved trip, a companion accepts responsibility for 17:00. A correction moves the deadline to **16:55**. At 16:51 there are four minutes left. The companion stays assigned, the earlier acceptance stays in history and a fresh acknowledgment is required.

![How the two travelers see a revised deadline and its source](screens/change.webp)

## Where AWS fits

Judges can try the guest experience on **AWS Amplify** without installing anything: the Delhi example and the temporary check run fully in the browser from a public link.

Text assistance can run on **Amazon Bedrock**. Amazon Nova 2 Lite in the Mumbai Region reads the delay update and the booking terms. It must answer in a fixed JSON shape, and Cutoff then checks every suggestion against the traveler's own words, exactly as it does for Meta. A suggested landing time that does not appear in the update is discarded. Each button names the provider that receives the text.

The Node service runs **AWS open-source Cedar 4.16.0** locally. It evaluates permissions using the signed-in account, current membership, task version, timing and acknowledgment. In a controlled two-session test, PostgreSQL rejected the old trip version with HTTP 409. On the current version, Cedar denied the report with HTTP 403. Neither attempt changed the trip. After the companion accepted 16:55, a single report committed. The owner reloaded and read that same revision. Provider status stayed unknown.

![Current-version report refusal and the separate read-only Cedar check](screens/refusal.webp)

Tests only show the cases someone thought of. So we also proved the rules with **Cedar Analysis**, AWS's open-source symbolic compiler for Cedar. For every request the schema allows and every possible trip state, the cvc5 solver confirms that nothing is allowed on an expired trip, that only members can see a trip, and that a report needs the holder's acceptance of the current deadline. An old acceptance can never authorize a report on a changed deadline. When we deliberately removed the revision check, the prover produced a counterexample. CI repeats the proofs on every push to `main` and every pull request, and the log is public in the repository's Actions tab.

The same rules can also run in **Amazon Verified Permissions**. One setup command moves them into the namespace the managed service requires and loads them with strict validation. The read-only access check then shows the AWS decision next to the local one. Across 4,000 generated trip states, the converted rules made the same decision as the originals under both Cedar 4.16 and Cedar 4.7, the version Verified Permissions runs.

## What changed in testing

We shortened the Meta response format so models could point to numbered clauses. Spark went from eight completed responses to 23 across the same 24 synthetic cases. One still timed out. Voice tests missed several time or negation cues. The transcript remains editable, and the traveler checks each term before Cutoff uses it. A comparison test also caught an easy mistake to make when reading a booking. Only the two change clauses belong in a deadline comparison.

We also fixed a parsing bug found in review. An update like “landing at 7:30 pm instead of 5:15” used to suggest 05:15, the superseded time. Cutoff now ignores the time after “instead of” or “rather than” and proposes 19:30. The traveler still confirms the arrival before it is used. The parser now also reads train updates such as “late by 5 hours, reaching Delhi at 22:00” and labels a station pickup as such, without mistaking a hotel's “guests arriving after 22:00” for the traveler's arrival.

Finally, five people who had not seen Cutoff tried it on a phone. Given the same fictional confirmation, only 1 of 5 named the 17:00 change deadline when reading it alone. With Cutoff, all 5 did. Cutoff took longer, a median of 74 seconds against 42, because it asks the traveler to confirm each time. Two questions came up that it does not answer yet: whether a waiting allowance covers a delay, and whom to contact. See the [results and their limits](USER-TEST.md).

## AI tools we used

- **OpenAI Codex** for implementation, design integration, debugging, testing, documentation, demo scripting and editing.
- **Claude** (Anthropic) for code review, the “instead of” parsing fix, train arrival support, the WhatsApp and email buttons, the Cedar Analysis proofs, the Amazon Verified Permissions adapter and setup script, the Amazon Bedrock provider, the hosted Amplify build, their tests, the CI workflow, LICENSE, SECURITY.md and these submission updates.
- **OpenAI image generation** for the original travel objects.
- **dots**, OpenAI's AI assistant, for developing the landing concept with the team.
- **Amazon Bedrock** (Amazon Nova 2 Lite) at runtime for text, only when the operator chooses it and a traveler opts in. It proposes values under the same checks as Meta.
- **Meta Model API** at runtime, only when a traveler opts in: Muse Voice Transcribe 1.0, Ember 1.1, Spark 1.3 and Wonder 1.0. They propose values. They never confirm terms, grant access or save a trip.
- **eSpeak NG** for synthetic voice test fixtures and **Kokoro-82M** for the demo video narration.

Full credits and licenses are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## What comes next

Watch bookings before the trip and warn the traveler the moment a delay puts a deadline at risk. Read live flight and train status. Accept a forwarded confirmation instead of short excerpts.

## Limits

This is a local event build with fictional data. It cannot track a plane or train, contact a driver, grant a refund or verify a new reservation. The five-person check is small, used fictional terms and did not measure time saved on a real trip.

[Reproduce the case](REVIEW.md) · [Measurements](TESTING.md) · [Implementation](ARCHITECTURE.md) · [AI assistance, assets and licenses](../THIRD_PARTY_NOTICES.md)
