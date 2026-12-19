# Cutoff

[![CI](https://github.com/biney25/cutoff/actions/workflows/ci.yml/badge.svg)](https://github.com/biney25/cutoff/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**132 minutes until landing. 12 minutes to act.** When winter fog delays a flight or train, the deadline that matters is often the one for changing your next booking, and it comes before you arrive. Cutoff finds that deadline in your booking terms, shows the exact clause it came from and drafts the message to send.

**[Try the hosted demo](https://cutoff.amplify.app)** (no sign-up) · **[Watch the demo video](https://www.youtube.com/watch?v=VIDEO_ID)** (under 3 minutes)

![The Delhi example shows the 17:00 request deadline alongside the original wording and the 19:20 ready time.](docs/screens/sample.webp)

## Where AWS fits

- **Amazon Bedrock** runs the optional text assistance on Amazon Nova 2 Lite in the Mumbai Region. It reads delay updates and booking terms, and every suggestion is checked against the traveler's own words before it is shown.
- **AWS Amplify** serves the no-sign-up demo, so the Delhi example and the temporary check run from a public link.
- **Cedar**, AWS's open-source policy engine, decides who may act on a shared trip. **Cedar Analysis** proves its key properties on every push to `main` and every pull request, and **Amazon Verified Permissions** can run the same rules as a managed service.

[Short write-up](docs/SUBMISSION.md) · [AWS setup](docs/AWS-SETUP.md) · [Review walkthrough](docs/REVIEW.md) · [Test results](docs/TESTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Credits and AI disclosure](THIRD_PARTY_NOTICES.md)

## Why it matters

North India's winter fog is predictable, and so is the damage. The DGCA treats [10 December to 10 February](https://www.business-standard.com/amp/india-news/180-flights-cancelled-due-to-fog-in-north-india-125123000942_1.html) as the official fog season for flights. On one Monday in December 2025, Delhi airport recorded [more than 800 delays and over 220 cancellations](https://scroll.in/latest/1089333/scroll_in). Trains fare worse: on one day the Delhi Division reported [more than 50 trains running up to six hours late](https://www.newsonair.gov.in/dense-fog-disrupts-flight-and-train-operations-in-delhi-ncr-region).

Each delay can break the ride, hotel or tour booked after it. Cutoff works for late flights and late trains, and the draft opens in WhatsApp or email with one tap. You can do that without signing up. If someone else takes the task, both travelers can see the deadline they accepted and whether it changed.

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
- **[Check my trip](http://localhost:4173/check)** starts a temporary, editable check. Enter a fictional delay and short excerpts. Choose _Find times on this device_ or fill in the details yourself. Reloading clears the draft.
- **[Private trips](http://localhost:4173/trips)** require a local account. Use two browser profiles on this computer for the owner and companion. The [walkthrough](docs/REVIEW.md) reproduces the changed deadline, the refusals and the single report.

The example uses **19 December 2026, Asia/Kolkata**. Personal checks use the real clock. Use a future date for a new check. This event build is for synthetic information only.

## AWS in detail

Setup for every AWS piece is in [AWS setup](docs/AWS-SETUP.md). All of it fits the AWS free plan.

### Cedar

Cutoff runs the **[AWS open-source Cedar policy engine](https://github.com/cedar-policy/cedar)** locally. The server asks Cedar whether an authenticated traveler may perform a specific action on the current trip. A companion who accepted 17:00 can still read the updated trip, but cannot report against 16:55 until they accept it. PostgreSQL separately checks the revision and commits the trip, history and operation receipt together.

See the [policies](apps/api/access.cedar), [schema](apps/api/access.cedarschema), [authorization adapter](apps/api/policy.ts) and [transaction code](apps/api/trips.ts).

### Proven with Cedar Analysis

The rules are also checked with **[Cedar Analysis](https://aws.amazon.com/blogs/opensource/introducing-cedar-analysis-open-source-tools-for-verifying-authorization-policies)**, AWS's open-source symbolic compiler for Cedar, and the cvc5 solver. [The proofs](tools/cedar-proofs/src/main.rs) cover every request the schema allows and every possible trip state, not a sample. They show, among other things, that nothing is allowed on an expired trip, that only members can see a trip, and that a report needs the holder's acceptance of the current deadline, so an old acceptance can never authorize it. A mutation check removes the revision guard and confirms the prover catches it.

```sh
CVC5=/path/to/cvc5 npm run prove
```

This needs Rust and [cvc5 1.3.1](https://github.com/cvc5/cvc5/releases/tag/cvc5-1.3.1). [CI](.github/workflows/ci.yml) runs it on every push to `main` and every pull request.

### Optional Amazon Verified Permissions

The same rules can run in **[Amazon Verified Permissions](https://aws.amazon.com/verified-permissions/)**, AWS's managed Cedar service. With your AWS credentials configured, run:

```sh
AWS_REGION=ap-south-1 npm run avp:setup
CUTOFF_AVP_STORE=<printed store ID> AWS_REGION=ap-south-1 npm start
```

The setup moves the rules into a `Cutoff` namespace, which Verified Permissions requires, and loads them into a policy store with strict validation. On practice trips, _View access check_ then shows the AWS decision next to the local one and whether they match. Local Cedar still makes every real decision, so a slow or unreachable AWS call changes nothing. The preview sends account and trip IDs and the trip's access state, never names, booking terms or messages. Use `npm run avp:setup -- --dry-run` to inspect the bundle without calling AWS.

### Hosted demo on AWS Amplify

`npm run build:hosted` builds the same app as a static site. The Delhi example and the temporary check run fully in the browser. Accounts, private trips and AI assistance need the server, so on the hosted demo they point to these local setup steps instead. Each app route gets its own copy of the page, so direct links work without a rewrite rule. [amplify.jsonc](amplify.jsonc) and [amplify.yml](amplify.yml) hold the build settings for the newer and older Amplify consoles, and [customHttp.yml](customHttp.yml) the security headers that the older Amplify Hosting applies. CI builds the hosted version on every push to `main` and every pull request.

## Optional AI assistance

The app works with assistance off. A separate process handles each explicit request, and every button names the provider it sends to.

- **Amazon Bedrock for text.** Set `CUTOFF_TEXT_PROVIDER=bedrock` and the usual AWS variables (`AWS_REGION=ap-south-1` and an access key). Amazon Nova 2 Lite then reads updates, suggests terms, compares two clauses and shortens drafts. See [AWS setup](docs/AWS-SETUP.md).
- **Meta Model API.** Set `CUTOFF_META_FILE` to the **absolute path** of a private file outside the repository containing `META_MODEL_API_KEY`. Muse Voice Transcribe returns editable words. Without Bedrock, Muse Ember, Spark and Wonder handle text. Voice always uses Meta, because transcription services are not on the AWS free plan.

Check every suggestion. A model cannot mark a term checked, grant access, save a trip or send a message. Never put credentials into a client variable, Git, console output or an issue.

The service has no live flight or train feed, provider integration, notification sender or refund authority. _Copy_ only copies. _Open in WhatsApp_ and _Open in email_ start a message in the traveler's own app. Cutoff stores no contact and sends nothing. _I requested a change_ records a traveler’s report. A provider’s response remains unknown.

## Develop and verify

| Command                 | What runs                                                                      |
| ----------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`           | Local API and Vite development server                                          |
| `npm test`              | Domain, input, PostgreSQL, real Cedar, Verified Permissions and Bedrock checks |
| `npm run test:e2e`      | Browser journeys against a separate local database and the current build       |
| `npm run check`         | Lint, type check, build, tests and browser journeys                            |
| `npm run test:capacity` | Optional loopback benchmark with isolated synthetic sessions                   |
| `npm run prove`         | Cedar Analysis proofs of the access rules (needs Rust and cvc5)                |
| `npm run avp:setup`     | Create or refresh the optional Verified Permissions policy store               |

[GitHub Actions](.github/workflows/ci.yml) runs lint, the type check, the build, `npm test`, the hosted build and the Cedar Analysis proofs on every push to `main` and every pull request. The browser journeys run there on request from the Actions tab.

Browser tests use installed Chrome on Windows. For Edge, set `CUTOFF_BROWSER` to `msedge`. On other platforms install the test browser with `npx playwright install chromium`. Run the build before invoking browser tests alone. The automated checks do not call Meta or Bedrock.

## Roadmap

- **Watch before you travel.** Add bookings ahead of the trip and get a warning the moment a delay puts a deadline at risk.
- **Live arrival times.** Read flight and train status instead of asking the traveler to type it.
- **Whole confirmations.** Accept a forwarded email or a screenshot instead of short excerpts.

## Local storage and cleanup

PostgreSQL defaults to `%LOCALAPPDATA%\Cutoff\v1` on Windows and `~/.local/share/Cutoff/v1` elsewhere. Set `CUTOFF_DATA_DIR` to an empty private directory before starting to isolate a review. Leave `CUTOFF_DATABASE_URL` unset for the embedded database. The HTTP port defaults to 4173 and the database port to 54863. Override them with `PORT` and `CUTOFF_DB_PORT`.

If startup says _guest only_, use the signed-out example or manual check. For private trips, check the directory permissions, installed native package and database port, then restart. [Readiness](http://localhost:4173/v1/ready) returns the policy version when the database and schema are available.

Delete a trip in its settings, leave any shared trips, then delete the account from Account. To dispose of an isolated review database, stop the service and remove only the private data directory you set aside for that review. Keep recovery keys, local database files and invitation links private.

Built for [AWS Winter Hacks](https://www.wemakedevs.org/aws/winter). The code is released under the [MIT License](LICENSE). Third-party materials retain their own licenses. See [SECURITY.md](SECURITY.md) for how to report a problem.
