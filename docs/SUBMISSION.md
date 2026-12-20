# Cutoff · The deadline before the delay

**WinterSoldiers** · Tushar Aggarwal and Arush Giri · [AWS Winter Hacks](https://www.wemakedevs.org/aws/winter)

**[Watch the 2:53 demo](https://youtu.be/Rb98Is0mjCw) · [Read the AWS Builder Center article](https://builder.aws.com/content/3NkKy5HPhhW9uY6zbHNuUdjWZoW/our-flight-was-132-minutes-away-we-had-12-minutes-to-act)**

[Try Delhi](https://cutoff.amplify.app/sample) · [Change the deadline](https://cutoff.amplify.app/sample?handoff=1) · [Check a fictional trip](https://cutoff.amplify.app/check) · [Read the build story](BUILD-STORY.md)

## The problem

At 16:48 in Delhi, fog pushes your flight to 19:00. The cab is booked for 18:00. The confirmation says “Request a pickup change before 17:00.” You have **132 minutes until landing and 12 minutes to act**.

## What we built

Cutoff helps travelers facing winter flight and train delays decide whom to contact first. Confirm an arrival, the booking terms and the time needed to reach each stop. Cutoff ranks open requests by deadline, quotes the relevant clause and drafts an editable message. The traveler controls sending.

In Delhi, 20 minutes to leave the terminal puts you at the cab at 19:20, **80 minutes late**. Switch to a ride that follows the flight and Cutoff asks for the adjusted pickup time. It leaves an unspecified tour deadline unresolved.

![The Delhi decision next to the wording that supports it](screens/sample.webp)

## Where AWS fits

AWS Amplify Hosting serves the guest site. The browser loads AWS open-source Cedar on demand for a fictional handoff. Dev accepts 17:00. At 16:51, Mira changes the deadline to 16:55. Dev can read the trip, must accept again and can then log one request. The provider’s response stays unknown.

The local Node.js service rechecks permissions for signed-in accounts before writing to PostgreSQL. [Cedar Analysis and cvc5](../tools/cedar-proofs/src/main.rs) check the policy across 14 request shapes. Removing the revision guard produced a counterexample. [The proof job](https://github.com/biney25/cutoff/actions/runs/50615901340/job/156182522029) completed 242 checks with zero failures. These results concern the policy within its schema. [API and browser tests](TESTING.md) cover the surrounding system.

## What we learned

In a [small phone exercise](USER-TEST.md), one of five first-time users named the deadline unaided. All five did with Cutoff. Median time rose from 42 seconds to 74. Everyone read the same fictional booking first and the app task required data entry. Two people hesitated over time formats. We added an editable example and support for both 7 PM and 19:00. A follow-up test is still ahead.

## AI tools we used

- **OpenAI Codex** for implementation, design integration, debugging, testing, documentation, demo scripting and editing.
- **Claude** (Anthropic) for code review, the “instead of” parsing fix, train arrival support, the WhatsApp and email buttons, the Cedar Analysis proofs, the Amazon Verified Permissions adapter and setup script, the Amazon Bedrock provider, the hosted Amplify build, their tests, the CI workflow, LICENSE, SECURITY.md and these submission updates.
- **OpenAI image generation** for the original travel objects.
- **Dot**, for developing the landing concept with the team.
- **Amazon Bedrock** integration with simulated responses in tests. The public demo runs without a model.
- **Meta Model API** for opt-in runtime assistance with Muse Voice Transcribe 1.0, Ember 1.1, Spark 1.3 and Wonder 1.0. They propose values. They never confirm terms, grant access or save a trip.
- **eSpeak NG** for synthetic audio test fixtures. Tushar recorded the narration for the submission cut.

Full credits and licenses are in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

[Review the example](REVIEW.md) · [Measurements and limitations](TESTING.md) · [Implementation](ARCHITECTURE.md)
