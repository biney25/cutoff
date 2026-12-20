# Cutoff

[![Delhi in the fog. A flight at 19:00, a pickup at 18:00 and a deadline at 17:00.](docs/figures/departure.png)](https://cutoff.amplify.app/)

**[Watch the 2:53 demo](https://youtu.be/Rb98Is0mjCw) · [Read the AWS Builder Center article](https://builder.aws.com/content/3NkKy5HPhhW9uY6zbHNuUdjWZoW/our-flight-was-132-minutes-away-we-had-12-minutes-to-act)**

[Try the Delhi example](https://cutoff.amplify.app/sample) · [Check a booking](https://cutoff.amplify.app/check) · [Try the handoff](https://cutoff.amplify.app/sample?handoff=1)

[![CI](https://github.com/biney25/cutoff/actions/workflows/ci.yml/badge.svg)](https://github.com/biney25/cutoff/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**132 minutes until landing. 12 minutes to act.** It’s 16:48 in Delhi. Fog delays your flight until 19:00. Your cab is booked for 18:00. Halfway down the confirmation is the line that changes what you do next.

> Request a pickup change before 17:00.

Cutoff helps travelers with delayed flights and trains find the first booking deadline they can still meet. It shows the wording behind the decision and prepares a message they can edit. The traveler chooses whether to send it.

## Try it in a minute

1. **[Open Delhi](https://cutoff.amplify.app/sample).** Allow 20 minutes to leave the terminal. You’ll be ready at 19:20, **80 minutes late**. The first action is to request a change before 17:00. Open **Why this decision?** to check the clause.
2. **Choose Follows flight.** The same arrival now calls for a question. Where and when should you meet the driver? The original pickup time alone no longer proves you’ll miss the ride.
3. **[Check a different trip](https://cutoff.amplify.app/check).** Choose **Fill example**, edit the arrival and select **Find times on this device**. Confirm the times and exit allowance, then choose **Use this booking → Prepare message**. WhatsApp and email open drafts. Cutoff sends nothing.

![Two different answers for the same flight and the draft from a separate guest check](docs/figures/mobile.png)

No account or AWS key is needed. Use fictional details. Refreshing clears a temporary check. For a train example and the hotel and tour cases, follow the [walkthrough](docs/REVIEW.md).

## Try the handoff without signing in

Dev agreed to handle the pickup before 17:00. At 16:51, Mira corrects the deadline to 16:55. Four minutes remain. Does Dev’s earlier promise still count?

**[Run the handoff](https://cutoff.amplify.app/sample?handoff=1)** and choose **16:55 → How Cedar decided**. Dev can read the new terms but cannot report. Choose **Accept 16:55 as Dev**, then **Log a practice request**. A second report is blocked. The provider’s response remains unknown.

![Cedar denies the report, allows it after acceptance, then denies another report](docs/figures/cedar.png)

The people and clock are fictional. The browser evaluates the actual policies. In the [two-profile local test](docs/TESTING.md#what-happened-at-the-write-boundary), a stale write returned **409**, a current write without fresh acceptance returned **403**, and the owner saw one report after Dev accepted again.

## Where AWS fits

![The public guest build, private local service and shared policy checks](docs/figures/architecture.png)

| Component | What it does | Inspect it |
| --- | --- | --- |
| AWS Amplify Hosting | Serves the static React guest app with direct links to the sample and editable check. | [Live site](https://cutoff.amplify.app/) · [Hosted build](scripts/hosted-pages.ts) |
| AWS open-source Cedar | Evaluates fictional handoffs in a WebAssembly worker. The private Node service checks real sessions before a PostgreSQL write. | [Worker](apps/web/cedar-practice.worker.ts) · [Policies](apps/api/access.cedar) |
| Cedar Analysis and cvc5 | Check policy properties across 14 request shapes. Removing the revision guard produces a counterexample. | [Proof code](tools/cedar-proofs/src/main.rs) · [242 checks, zero failures](https://github.com/biney25/cutoff/actions/runs/50615901340/job/156182522029) |

The optional Verified Permissions comparison was tested through local policy conversion. Bedrock tests used simulated responses. Neither service powers the public demo. See [AWS setup](docs/AWS-SETUP.md) for those boundaries.

## Why it matters

On 23 December 2025, the Delhi rail division reported [over 50 trains delayed by as much as six hours](https://www.newsonair.gov.in/dense-fog-disrupts-flight-and-train-operations-in-delhi-ncr-region). A week earlier, Delhi airport saw [over 800 delays in a day](https://amp.scroll.in/latest/1089333/delhi-over-200-flights-delayed-amid-smog-airport-says-disruptions-may-persist). We focused on the part of a delay a traveler can still change.

In our [small phone exercise](docs/USER-TEST.md), **1 of 5** named the 17:00 deadline from the confirmation alone and **5 of 5** with Cutoff. Median time rose from **42 to 74 seconds**. Everyone read the same case first, and the app task included typing and checking details. We added an editable example and support for both 7 PM and 19:00. We haven’t retested those changes.

## Find your way through the repo

| Question | Start here |
| --- | --- |
| What did we build for Winter Hacks? | [Short write-up](docs/SUBMISSION.md) · [Build story](docs/BUILD-STORY.md) · [AI tools and credits](THIRD_PARTY_NOTICES.md) |
| How does it decide what comes first? | [Evidence](packages/domain/evidence.ts) · [Time](packages/domain/time.ts) · [Ranking](packages/domain/decide.ts) |
| How does a shared trip stay consistent? | [Architecture](docs/ARCHITECTURE.md) · [Access facts](packages/domain/access.ts) · [Transactions](apps/api/trips.ts) |
| How do I reproduce the results? | [Review guide](docs/REVIEW.md) · [Measurements](docs/TESTING.md) · [Figures and sources](docs/figures/README.md) |

## Run it locally

Use **Node.js 22.17 or later, or Node.js 24**, with npm. Run it as a **normal user, not root**: the embedded PostgreSQL refuses to start as root, for example in a default Docker container or under `sudo`. The reference run used Windows x64, and the build is also tested on Linux. Keep npm’s optional packages enabled. On first launch, Cutoff initializes a local PostgreSQL cluster using the native package npm selected for your platform. No AWS account or model key is required.

```sh
git clone https://github.com/biney25/cutoff.git
cd cutoff
npm ci
npm run build
npm start
```

Open [localhost:4173](http://localhost:4173) after the service prints its address. The first start initializes PostgreSQL. The hostname matters for the origin check and secure cookies. Use a current browser, allow local cookies and keep the terminal running. Stop with Ctrl+C.

- **[Delhi example](http://localhost:4173/sample)** uses a fixed practice clock. Switch to _Follows flight_, then try a 20:45 arrival. It makes no API requests on a direct load.
- **[Handoff practice](http://localhost:4173/sample?handoff=1)** uses two fictional roles and the same Cedar policies as the server. It stores no trip and needs no credentials.
- **[Check my trip](http://localhost:4173/check)** starts a temporary, editable check. Enter a fictional delay and short excerpts. Choose _Find times on this device_ or fill in the details yourself. Reloading clears the draft.
- **[Private trips](http://localhost:4173/trips)** require a local account. Use two browser profiles on this computer for the owner and companion. The [walkthrough](docs/REVIEW.md) reproduces the changed deadline, the refusals and the single report.

The example uses **19 December 2026, Asia/Kolkata**. Personal checks use the real clock. Use a future date for a new check. This event build is for synthetic information only.

## AWS in detail

The app, tests and Cedar proofs work without credentials. For the optional cloud paths, check account permissions, region support and costs in [AWS setup](docs/AWS-SETUP.md).

### Cedar

Cutoff runs the **[AWS open-source Cedar policy engine](https://github.com/cedar-policy/cedar)** locally. The server asks Cedar whether an authenticated traveler may perform a specific action on the current trip. A companion who accepted 17:00 can still read the updated trip, but cannot report against 16:55 until they accept it. PostgreSQL separately checks the revision and commits the trip, history and operation receipt together.

See the [policies](apps/api/access.cedar), [schema](apps/api/access.cedarschema), [authorization adapter](apps/api/policy.ts) and [transaction code](apps/api/trips.ts).

### Proven with Cedar Analysis

The rules are also checked with **[Cedar Analysis](https://aws.amazon.com/blogs/opensource/introducing-cedar-analysis-open-source-tools-for-verifying-authorization-policies)**, AWS's open-source symbolic compiler for Cedar, and the cvc5 solver. [The proofs](tools/cedar-proofs/src/main.rs) check nine policy properties, evaluation errors and action reachability across 14 request shapes. Removing the revision guard makes the solver find a counterexample. [See the run with 242 checks and zero failures](https://github.com/biney25/cutoff/actions/runs/50505485134/job/155837961470).

```sh
CVC5=/path/to/cvc5 npm run prove
```

This needs Rust and [cvc5 1.3.1](https://github.com/cvc5/cvc5/releases/tag/cvc5-1.3.1). [CI](.github/workflows/ci.yml) runs it on every push to `main` and every pull request.

### Optional Amazon Verified Permissions

Preview the 14 namespaced rules locally, without credentials or AWS calls.

```sh
npm run avp:setup
```

When a managed policy store is configured, _View access check_ on a practice trip compares the remote result with local Cedar. The request contains account and trip IDs and access state. Names, booking terms and drafts stay out of it. The comparison can wait for AWS. Only local Cedar authorizes a write.

### Hosted demo on AWS Amplify

`npm run build:hosted` writes a static guest build to `dist/`. Run `npm run test:hosted` to exercise its public routes without a backend. `npm run build` restores the complete local app before `npm start`. See [the hosting guide](docs/AWS-SETUP.md) for deployment settings.

## Optional AI assistance

The app works with assistance off. A separate process handles each explicit request, and every button names the provider it sends to.

- **Meta Model API.** Set `CUTOFF_META_FILE` to the absolute path of a private file outside the repository containing `META_MODEL_API_KEY`. Meta Muse Voice Transcribe returns editable text. Meta text assistance uses Ember, Spark and Wonder when selected.
- **Amazon Bedrock for text.** Operators must explicitly choose a supported model. [AWS lists Nova 2 Lite as global-only from Mumbai](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-lite.html). The adapter never selects a cross-region profile on its own. See [AWS setup](docs/AWS-SETUP.md).

Check every suggestion. A model cannot mark a term checked, grant access, save a trip or send a message. Never put credentials into a client variable, Git, console output or an issue.

The service has no live flight or train feed, provider integration, notification sender or refund authority. _Copy_ only copies. _Open in WhatsApp_ and _Open in email_ start a message in the traveler's own app. Cutoff stores no contact and sends nothing. _I requested a change_ records a traveler’s report. A provider’s response remains unknown.

## Develop and verify

| Command                 | What runs                                                                      |
| ----------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`           | Local API and Vite development server                                          |
| `npm test`              | Domain, input, PostgreSQL, real Cedar, Verified Permissions and Bedrock checks |
| `npm run test:e2e`      | Browser journeys against a separate local database and the current build       |
| `npm run check`         | Lint, type check, build, tests and browser journeys                            |
| `npm run test:hosted`   | Guest checks against the static build, without the API server                  |
| `npm run test:capacity` | Optional loopback benchmark with isolated synthetic sessions                   |
| `npm run prove`         | Cedar Analysis proofs of the access rules (needs Rust and cvc5)                |
| `npm run avp:setup`     | Preview the Verified Permissions bundle locally without AWS calls              |

[GitHub Actions](.github/workflows/ci.yml) runs lint, the type check, the build, `npm test`, the hosted build and the Cedar Analysis proofs on every push to `main` and every pull request. The browser journeys run there on request from the Actions tab.

Browser tests use installed Chrome on Windows. For Edge, set `CUTOFF_BROWSER` to `msedge`. On other platforms install the test browser with `npx playwright install chromium`. Run the build before invoking browser tests alone. The automated checks do not call Meta or Bedrock.

## Roadmap

- **Watch before you travel.** Add bookings ahead of the trip and get a warning the moment a delay puts a deadline at risk.
- **Live arrival times.** Read flight and train status instead of asking the traveler to type it.
- **Whole confirmations.** Accept a forwarded email or a screenshot instead of short excerpts.

## Local storage and cleanup

PostgreSQL defaults to `%LOCALAPPDATA%\Cutoff\v1` on Windows and `~/.local/share/Cutoff/v1` elsewhere. Set `CUTOFF_DATA_DIR` to an empty private directory before starting to isolate a review. Leave `CUTOFF_DATABASE_URL` unset for the embedded database. The HTTP port defaults to 4173. Embedded PostgreSQL chooses an available loopback port. Use `PORT` or `CUTOFF_DB_PORT` to set a specific one.

If startup says _guest only_, use the signed-out example or manual check. For private trips, check the directory permissions, installed native package and database port, then restart. [Readiness](http://localhost:4173/v1/ready) returns the policy version when the database and schema are available.

Delete a trip in its settings, leave any shared trips, then delete the account from Account. To dispose of an isolated review database, stop the service and remove only the private data directory you set aside for that review. Keep recovery keys, local database files and invitation links private.

Built for [AWS Winter Hacks](https://www.wemakedevs.org/aws/winter). The code is released under the [MIT License](LICENSE). Third-party materials retain their own licenses. See [SECURITY.md](SECURITY.md) for how to report a problem.
