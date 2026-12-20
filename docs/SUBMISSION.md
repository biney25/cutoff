# Cutoff · The deadline before the delay

[Try Cutoff](https://cutoff.amplify.app/) · [Delhi example](https://cutoff.amplify.app/sample) · [Check a fictional trip](https://cutoff.amplify.app/check)

**132 minutes until landing. 12 minutes to act.** At 16:48 in Delhi, fog pushes a flight to 19:00. The pickup is fixed at 18:00. One line in the confirmation matters before either of those times.

> Request a pickup change before 17:00.

Allow 20 minutes to get outside and the traveler is ready at 19:20, 80 minutes late. Cutoff puts the change request first, shows the exact clause and drafts a message the traveler can edit. No sign-up is needed. A train delay works the same way.

![The Delhi pickup decision and its source](screens/sample.webp)

## When the answer changes

If the ride follows the flight, Cutoff asks for the adjusted meeting time. It keeps a tour with no change terms unresolved. A hotel still fits only if a separate ride is available.

The harder case involves two travelers. Dev accepts the 17:00 task. Mira corrects the deadline to 16:55. At 16:51, four minutes remain. Dev can read the update but needs to accept the correction before logging a request. Even restoring the original time creates a new revision.

![The updated clause and the companion’s access decision](screens/handoff.png)

## What AWS does

**AWS Amplify** hosts the guest site. In this build, **Try the handoff** runs AWS open-source **Cedar** on the device with fictional data. The private version checks the same policies on the Node server before writing to PostgreSQL. In a [two-profile test](REVIEW.md#two-people-one-correction), an old update received HTTP 409. Reporting without fresh acceptance received HTTP 403. After accepting, the companion logged one report and the owner read it back.

[Cedar Analysis](../tools/cedar-proofs/src/main.rs) checks the rules across 14 request shapes. Removing the revision guard produced a counterexample. [The proof run](https://github.com/biney25/cutoff/actions/runs/50505485134/job/155837961470) passed 242 checks. We tested the Verified Permissions conversion locally and the Bedrock adapter with simulated responses.

## What we learned

In the team’s [five-person phone exercise](USER-TEST.md), one traveler identified 17:00 unaided. All five identified it with Cutoff. Reading took a median of 42 seconds and using Cutoff took 74. Everyone read the same case first, and the second round included typing and checking fields. We added an editable example and support for entering 7 PM or 19:00. We haven’t repeated the exercise.

Cutoff cannot track vehicles, send a message, promise a refund or confirm a booking. A traveler’s report records their own action.

## AI tools we used

- **OpenAI Codex** for implementation, design integration, debugging, testing, documentation, demo scripting and editing.
- **Claude** (Anthropic) for code review, the “instead of” parsing fix, train arrival support, the WhatsApp and email buttons, the Cedar Analysis proofs, the Amazon Verified Permissions adapter and setup script, the Amazon Bedrock provider, the hosted Amplify build, their tests, the CI workflow, LICENSE, SECURITY.md and these submission updates.
- **OpenAI image generation** for the original travel objects.
- **Dot**, for developing the landing concept with the team.
- **Amazon Bedrock** integration with simulated responses in tests. The public demo runs without a model.
- **Meta Model API** for opt-in runtime assistance with Muse Voice Transcribe 1.0, Ember 1.1, Spark 1.3 and Wonder 1.0. They propose values. They never confirm terms, grant access or save a trip.
- **eSpeak NG** for synthetic voice test fixtures and **Kokoro-82M** for the demo video narration.

Full credits and licenses are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

[Review the example](REVIEW.md) · [Measurements and limitations](TESTING.md) · [Implementation](ARCHITECTURE.md)
