# Cutoff

**132 minutes until landing. 12 minutes to act.** A winter fog delay moves your Delhi arrival to 19:00. Your ride is booked for 18:00, but its confirmation says changes must be requested **before 17:00**. Waiting until you land would cost you the chance to ask in time.

Cutoff reads the terms you choose to share, puts the first decision next to its source and drafts a message you can take to the provider. You can do that without signing up. If someone else takes the task, both travelers can see the deadline they accepted and whether it changed.

![The Delhi example shows the 17:00 request deadline alongside the original wording and the 19:20 ready time.](docs/screens/sample.webp)

**[Demo video (under 3 minutes)](https://www.youtube.com/watch?v=VIDEO_ID)** · [Short write-up](docs/SUBMISSION.md) · [Review walkthrough](docs/REVIEW.md) · [Test results](docs/TESTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Credits and AI disclosure](THIRD_PARTY_NOTICES.md)

## Run it locally

Use **Node.js 24** with npm on a regular user account. The reference run used Windows x64. Keep npm’s optional packages enabled. On first launch, Cutoff initializes a local PostgreSQL cluster using the native package npm selected for your platform. No AWS account or model key is required.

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

## Why AWS matters

Cutoff runs the **[AWS open-source Cedar policy engine](https://github.com/cedar-policy/cedar)** locally. The server asks Cedar whether an authenticated traveler may perform a specific action on the current trip. A companion who accepted 17:00 can still read the updated trip, but cannot report against 16:55 until they accept it. PostgreSQL separately checks the revision and commits the trip, history and operation receipt together.

See the [policies](apps/api/access.cedar), [schema](apps/api/access.cedarschema), [authorization adapter](apps/api/policy.ts) and [transaction code](apps/api/trips.ts). There is no AWS-hosted endpoint or cloud deployment in this version.

## Optional Meta assistance

The app works with assistance off. For funded testing, set `CUTOFF_META_FILE` in the server environment to the **absolute path** of a private file outside the repository containing the `META_MODEL_API_KEY` variable. Then restart the service. Never put credentials into a client variable, Git, console output or an issue.

A separate process handles explicit requests to the [Meta Model API](https://dev.meta.ai/products/meta-model-api). Muse Voice Transcribe returns editable words. Ember handles quick updates, Spark handles mixed terms and Wonder compares two conflicting lines on request. Check every suggestion. A model cannot mark a term checked, grant access, save a trip or send a message.

The service has no live flight feed, provider integration, notification sender or refund authority. _Copy_ only copies. _I requested a change_ records a traveler’s report. A provider’s response remains unknown.

## Develop and verify

| Command                 | What runs                                                                |
| ----------------------- | ------------------------------------------------------------------------ |
| `npm run dev`           | Local API and Vite development server                                    |
| `npm test`              | Domain, input, PostgreSQL and real Cedar checks                          |
| `npm run test:e2e`      | Browser journeys against a separate local database and the current build |
| `npm run check`         | Lint, type check, build, tests and browser journeys                      |
| `npm run test:capacity` | Optional loopback benchmark with isolated synthetic sessions             |

Browser tests use installed Chrome on Windows. For Edge, set `CUTOFF_BROWSER` to `msedge`. On other platforms install the test browser with `npx playwright install chromium`. Run the build before invoking browser tests alone. The automated checks do not call Meta.

## Local storage and cleanup

PostgreSQL defaults to `%LOCALAPPDATA%\Cutoff\v1` on Windows and `~/.local/share/Cutoff/v1` elsewhere. Set `CUTOFF_DATA_DIR` to an empty private directory before starting to isolate a review. Leave `CUTOFF_DATABASE_URL` unset for the embedded database. The HTTP port defaults to 4173 and the database port to 54863. Override them with `PORT` and `CUTOFF_DB_PORT`.

If startup says _guest only_, use the signed-out example or manual check. For private trips, check the directory permissions, installed native package and database port, then restart. [Readiness](http://localhost:4173/v1/ready) returns the policy version when the database and schema are available.

Delete a trip in its settings, leave any shared trips, then delete the account from Account. To dispose of an isolated review database, stop the service and remove only the private data directory you set aside for that review. Keep recovery keys, local database files and invitation links private.

Built for [AWS Winter Hacks](https://www.wemakedevs.org/aws/winter). The work is public for review. Third-party materials retain their own licenses.
