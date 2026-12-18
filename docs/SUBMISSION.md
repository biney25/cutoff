# Cutoff · The deadline before the delay

**[Watch the demo video (under 3 minutes)](https://www.youtube.com/watch?v=VIDEO_ID)**

**132 minutes until landing. 12 minutes to act.** At 16:48 in Delhi, winter fog moves a traveler’s expected landing to 19:00. Their fixed ride is at 18:00. Buried in the confirmation is a more urgent line.

> Request a pickup change before 17:00.

With 20 minutes to get out of the terminal, the traveler expects to reach the pickup point at 19:20. They can ask for a change now. Cutoff shows the arithmetic, the exact clause and an editable request before it asks them to create an account.

![The landing estimate and pickup deadline in the signed-out example](screens/sample.webp)

## When the answer changes

The same printed time means something different if a ride follows the flight. In that case Cutoff asks for the adjusted meeting time. A hotel still fits at 20:10 only if an independent ride is possible. A walking tour with just a starting time stays unresolved.

![A flight-adjusted pickup leads to a question about the meeting time](screens/adjust.webp)

In a saved trip, a companion accepts responsibility for 17:00. A correction moves the deadline to **16:55**. At 16:51 there are four minutes left. The companion stays assigned, the earlier acceptance stays in history and a fresh acknowledgment is required.

![How the two travelers see a revised deadline and its source](screens/change.webp)

## Where AWS fits

The Node service runs **AWS open-source Cedar 4.16.0** locally. It evaluates permissions using the signed-in account, current membership, task version, timing and acknowledgment. In a controlled two-session test, PostgreSQL rejected the old trip version with HTTP 409. On the current version, Cedar denied the report with HTTP 403. Neither attempt changed the trip. After the companion accepted 16:55, a single report committed. The owner reloaded and read that same revision. Provider status stayed unknown.

![Current-version report refusal and the separate read-only Cedar check](screens/refusal.webp)

## What changed in testing

We shortened the Meta response format so models could point to numbered clauses. Spark went from eight completed responses to 23 across the same 24 synthetic cases. One still timed out. Voice tests missed several time or negation cues. The transcript remains editable, and the traveler checks each term before Cutoff uses it. A comparison test also caught an easy mistake to make when reading a booking. Only the two change clauses belong in a deadline comparison.

We also fixed a parsing bug found in review. An update like “landing at 7:30 pm instead of 5:15” used to suggest 05:15, the superseded time. Cutoff now ignores the time after “instead of” or “rather than” and proposes 19:30. The traveler still confirms the arrival before it is used.

## AI tools we used

- **OpenAI Codex** for implementation, design integration, debugging, testing, documentation, demo scripting and editing.
- **Claude** (Anthropic) for code review, the “instead of” parsing fix and its tests, and these submission updates.
- **OpenAI image generation** for the original travel objects.
- **Dot** for developing the landing concept with the team.
- **Meta Model API** at runtime, only when a traveler opts in: Muse Voice Transcribe 1.0, Ember 1.1, Spark 1.3 and Wonder 1.0. They propose values. They never confirm terms, grant access or save a trip.
- **eSpeak NG** for synthetic voice test fixtures and **Kokoro-82M** for the demo video narration.

Full credits and licenses are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## Limits

This is a local event build with fictional data. It cannot track a plane, contact a driver, grant a refund or verify a new reservation. No one has measured time saved by real travelers.

[Reproduce the case](REVIEW.md) · [Measurements](TESTING.md) · [Implementation](ARCHITECTURE.md) · [AI assistance, assets and licenses](../THIRD_PARTY_NOTICES.md)
