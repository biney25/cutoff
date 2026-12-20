# How Cutoff makes a decision

A traveler supplies an arrival and a short statement from a booking. A requirement says when they must arrive. A separate rule says what to do, under what condition and by when. Keeping those facts separate is how an 18:00 pickup can generate a 17:00 deadline.

![Amplify, the guest browser, the local Node service and the shared Cedar rules](figures/architecture.png)

[Try the guest handoff](https://cutoff.amplify.app/sample?handoff=1) · [Inspect the two-profile results](TESTING.md#what-happened-at-the-write-boundary)

<details>
<summary>Full data flow including the optional provider adapters</summary>

```mermaid
flowchart LR
  E[Delhi example] --> R[Time and evidence rules]
  E -->|Try the handoff| F[Fictional trip in a browser worker]
  F --> BROWSER[Cedar WebAssembly]
  G[Temporary check] --> R
  G -->|Explicit opt-in only| W[Separate assist worker]
  W -->|Text, when configured| K[Amazon Bedrock]
  W -->|Voice, or text otherwise| M[Meta Model API]
  W -->|Unconfirmed proposal| G
  H[AWS Amplify: static guest build] --> E
  H --> G
  R --> D[Decision and draft]
  D -->|Review and save| N[Local Node service]
  B[Second signed-in profile] --> N
  N -->|Validate again| R
  N -->|Current account and trip| C[AWS open-source Cedar]
  N -->|Authorized transaction| P[(PostgreSQL)]
  N -.->|Optional read-only preview| V[Amazon Verified Permissions]
  A[Cedar Analysis proofs in CI] -.->|Proves properties of| C
```

</details>

The [practice worker](../apps/web/cedar-practice.worker.ts) loads Cedar only when a visitor opens the handoff. It accepts fixed practice moves and builds fictional access requests from [the same facts](../packages/domain/access.ts) as the server. It has no authority over a private trip. The local service derives real identities from its session and rechecks permission before each private write.

## Where information lives

| Mode           | Clock                                                      | Persistence                        | Authority                                            |
| -------------- | ---------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------- |
| `/sample`      | 16:48 IST, 19 Dec 2026                                     | React state only                   | A fictional incident with switchable assumptions     |
| `/check`       | Service time when available, otherwise labeled device time | Tab memory, including unsaved text | User checks the time, source, action and assumptions |
| Saved practice | Owner-controlled checkpoints                               | Local PostgreSQL                   | Signed-in owner and optional companion               |
| Saved trip     | Service time                                               | Local PostgreSQL                   | Same membership and policy checks as practice        |

Account expiry, link validity and retention always use the service clock. A saved practice trip starts at the original landing time. Its clock can move through 16:48, 16:50, 16:51 and 16:55.

## Evidence and time

[Evidence parsing](../packages/domain/evidence.ts) distinguishes a fixed pickup, a service that adjusts to a flight and a provider that merely tracks it. A hotel opening time cannot establish the latest permitted arrival. A conflicting clause, uncertain condition or missing rule needs review. Suggestions can be wrong.

[Input validation](../packages/contracts/input.ts) checks the submitted wording and required fields. [Time calculations](../packages/domain/time.ts) resolve the calendar date, local time, offset and IANA zone to an instant. A nonexistent time needs correction. A repeated time requires choosing its offset.

- Expected ready time is the arrival, by flight or train, plus the traveler’s total allowance to that booking.
- For fixed requirements, margin is the required instant minus expected readiness. Negative means late.
- A relative change rule subtracts elapsed minutes from the fixed pickup. _More than_ and _before_ exclude equality. _At least_ and _by_ include the exact instant.
- [Ranking](../packages/domain/decide.ts) uses the applicable, checked action deadline. A closed window, unknown condition, reported request and booking that still fits have different next steps.
- A separate ride is an explicit assumption for the hotel. A dependent transfer cannot silently clear the hotel.

## The authorization boundary

![A deadline correction preserves read access and requires a new acceptance before reporting](figures/handoff.png)

The service loads the [Cedar schema](../apps/api/access.cedarschema) and [policies](../apps/api/access.cedar) through the [official engine](https://github.com/cedar-policy/cedar/tree/main/cedar-wasm). A failed bundle validation prevents private operations. [The adapter](../apps/api/policy.ts) derives entities from the signed-in account and stored records. A client cannot supply its own role. [Cedar Analysis proofs](../tools/cedar-proofs/src/main.rs) check properties of these rules for every well-typed request. An optional [Verified Permissions adapter](../apps/api/avp.ts) sends the same request to a managed AWS policy store for the read-only access check only.

The [state transitions](../packages/domain/work.ts) distinguish a trip revision from a booking task version. A contact action has a type, version, phase, cutoff and inclusion rule. Reassigning the task, changing the obligation or crossing its deadline can invalidate an acknowledgment. A label change alone need not. Reporting, correcting a report and finishing follow-up are separate operations.

1. [The HTTP boundary](../apps/api/http.ts) checks the host, write origin, request guard, body type and size. Account operations use Argon2id, digest-only sessions and one-time recovery keys. Cookies are Secure, HttpOnly and SameSite=Lax. Sessions expire after 30 idle minutes or 12 hours total.
2. [The trip service](../apps/api/trips.ts) checks membership and the observed trip revision. A stale write by a current member gets a 409 conflict. An unauthorized reader cannot use that check to inspect a private trip.
3. [The command handler](../apps/api/changes.ts) re-evaluates the action and checks the requested outcome with Cedar. The current holder needs a matching acknowledgment. A current-version refusal is separate from a stale read.
4. A successful change updates the trip, retained history and operation receipt inside a PostgreSQL transaction. Reusing an operation ID with a different payload fails. A lost response can be reconciled against a receipt, with a fresh membership check. A former companion cannot reclaim an earlier receipt by rejoining.
5. Visible clients poll roughly every 15 seconds and recheck on return. Polling does not extend the session. An offline or stale view cannot commit changes. Private data is hidden after five minutes without a successful read or sooner on a confirmed access error.

## Assistance and limits

[The worker](../apps/assist/worker.ts) receives the Meta credential path and, when Bedrock is selected, a limited set of AWS variables. [Bedrock](../apps/assist/bedrock.ts) requires explicit model selection and a structured tool response. The server never switches a failed request to another provider. [The shared adapter](../apps/assist/muse.ts) checks excerpts and accepts an arrival time only when it agrees with the local parser. The traveler resolves disagreements. The worker has no trip mutation API. Meta voice transcription is a separate opt-in action limited to 20 seconds of mono WAV.

The [database schema](../infra/001.sql) supports an owner and one companion. An account can belong to five trips. A temporary check can include three bookings. After saving, the owner can add more, up to eight per trip. Each trip retains up to 80 recent changes. A one-use invitation expires after 30 minutes. Trips expire after 30 days. Receipts expire after 24 hours. A startup and periodic sweep clears expired records. Logical expiry can precede physical removal.

This version binds to loopback. The database runs on the same computer and includes a local migration account and limited runtime role. Anyone with sufficient access to the host may be able to read its files. No cloud identity, hosted server, production backup, real booking integration or third-party retention guarantee is claimed. The app calls AWS only for two optional features: Bedrock text assistance when `CUTOFF_TEXT_PROVIDER=bedrock`, and the Verified Permissions preview when `CUTOFF_AVP_STORE` is set. The [hosted demo](AWS-SETUP.md#1-hosted-guest-demo-on-aws-amplify) is the static guest build with no server: it makes no API calls at all.
