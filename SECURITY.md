# Security

Cutoff is a local event build. It binds to `127.0.0.1`, keeps its PostgreSQL cluster on the same computer and is meant for fictional trip details only. Do not enter real booking codes, names, contact details or payment information.

## Reporting a problem

Open a GitHub issue that describes the affected area in general terms, without exploit steps, and ask for a private contact. Never post credentials, recovery keys, invitation links or database files in an issue.

## What the build already does

- Passwords are hashed with Argon2id. Sessions are stored as digests and expire after 30 idle minutes or 12 hours.
- Cookies are Secure, HttpOnly and SameSite=Lax. Writes check the host, origin and a request guard.
- Every private action is checked by the AWS open-source Cedar engine against the signed-in account and stored trip, never against a role sent by the client.
- PostgreSQL rejects stale trip revisions, and a reused operation ID with a different payload fails.
- Cedar Analysis proves key properties of the access rules for every well-typed request. CI fails if a proof breaks.
- The optional Verified Permissions preview sends account and trip IDs and the trip's access state to the configured AWS policy store. It never sends names, booking terms or messages, and it never changes a local decision.
- Optional model assistance runs in a separate process with no database access. A model cannot mark a term checked, grant access or save a trip.

## Guest practice

The optional handoff loads a static WebAssembly file and runs Cedar in a worker. That worker receives fictional choices only and cannot authorize a server operation. Its policy permits WebAssembly compilation while the main page retains its existing script restrictions. If the runtime fails to load, practice pauses until a successful retry. The temporary check and Delhi example remain available.

## Out of scope

There is no hosted server, cloud identity, production backup or real booking integration. The hosted demo on AWS Amplify is a static build that makes no API calls. The older Amplify Hosting applies the security headers in `customHttp.yml`. The newer AWS Amplify does not support custom headers for static sites. The app calls AWS only for two optional features: Amazon Bedrock text assistance when `CUTOFF_TEXT_PROVIDER=bedrock`, which sends only the text a traveler chooses to submit, and the read-only access check when `CUTOFF_AVP_STORE` is set. Anyone with enough access to the host computer may be able to read the local database files.
