# Our flight was 132 minutes away. We had 12 minutes to act.

*Building Cutoff for winter travel in India, and learning when a friend’s “yes” expires.*

By Tushar Aggarwal and Arush Giri · WinterSoldiers · AWS Winter Hacks

It’s 16:48 in Delhi. Fog has pushed your flight to 19:00. Your cab is booked for 18:00. You have time to finish your tea, find a charger and call the driver when you land.

Then you read the confirmation again.

> Fixed pickup by 18:00. Request a pickup change before 17:00.

You have twelve minutes.

That’s the fictional trip we used to build [Cutoff](https://cutoff.amplify.app/). The setting comes from a real winter. On one Monday in December 2025, Delhi airport saw [more than 800 delays and over 220 cancellations](https://amp.scroll.in/latest/1089333/delhi-over-200-flights-delayed-amid-smog-airport-says-disruptions-may-persist). The next week, Indian Railways’ Delhi Division reported [more than 50 trains running up to six hours late](https://www.newsonair.gov.in/dense-fog-disrupts-flight-and-train-operations-in-delhi-ncr-region).

We wanted to help a traveler answer one question while they still had a choice. Which booking should I act on first?

## Three times in two lines

Try the [Delhi example](https://cutoff.amplify.app/sample). The plane lands at 19:00. You allow 20 minutes to get outside. You’ll reach the pickup at 19:20, eighty minutes after the cab was due.

That calculation tells you how late you’ll be. It still hasn’t told you what to do.

We store the pickup requirement and the rule for changing it separately. The first compares your ready time with 18:00. The second tells you to request a change before 17:00. At exactly 17:00, “before” has expired. If the booking said “by 17:00” instead, that instant would still count.

Now switch **Fixed pickup** to **Follows flight**. The arithmetic hasn’t changed. The evidence has. The printed time alone can no longer tell us whether you’ll miss your ride. Cutoff asks you to confirm the meeting time.

![A fixed pickup, a ride that follows the flight and an editable message in a separate check](figures/mobile.png)

The same restraint matters when there are several bookings. A 09:00 tour start tells us nothing about the last moment to change it. The hotel may still work if you have an independent ride. We keep those assumptions visible and rank the checked requests you can still make.

## The slower result was the useful one

We gave five first-time users the same fictional confirmation on a phone. First they read it unaided. Then they tried Cutoff. We listened for one detail in their answers. Did they actually say **17:00**?

![One of five named 17:00 unaided and five of five with Cutoff. Median times were 42 and 74 seconds.](figures/five-people.png)

Four people already understood that they needed to change their ride. The missing piece was *when*. That’s why the first line on the decision screen pairs the verb with the deadline. The exact clause sits beside it, so you can check our reading.

The second round took longer. Typing and checking a booking is more work than reading, and everyone had already seen the case. We can’t separate practice from the effect of the interface. Two people hesitated over the time format. We added an editable example and made **7 PM** and **19:00** resolve to the same arrival. We haven’t repeated the [exercise](USER-TEST.md) since those changes.

## Then we gave the phone to a friend

Imagine Dev agrees to contact the cab company while Mira boards. At 16:51, Mira corrects the deadline from 17:00 to 16:55. Dev’s screen still says there’s time. Mira thinks Dev is handling it. Who can record the request?

Our first instinct might be to check the assignee. That would answer *who*, but it would miss *what they agreed to*.

![Mira corrects the time. Dev can read, must accept again and may then record one request.](figures/handoff.png)

We use AWS’s open-source [Cedar](https://github.com/cedar-policy/cedar) policy engine. Our rule for reporting checks the traveler, the revision they accepted, the current phase and the terms. Here is the guard from our [policy file](../apps/api/access.cedar).

```cedar
forbid(principal, action == Action::"report", resource)
unless {
  resource has ackHolder && resource.ackHolder == principal &&
  resource.ackRevision == resource.revision && resource.ackPhase == resource.phase &&
  resource.sameTerms && context.outcomeValid
};
```

Why keep a revision if we already have the time? Imagine Mira changes 17:00 to 16:55 and then back to 17:00. A comparison of clock values says nothing changed. The revision tells us Dev has missed two edits.

[Try it in the browser](https://cutoff.amplify.app/sample?handoff=1). Choose **16:55** and open **How Cedar decided**. Dev can read the correction. Reporting is blocked. Accept again and log one practice request. Reporting closes, and the driver’s answer stays unknown.

![The same Cedar action is denied, allowed after acceptance, then denied after the report](figures/cedar.png)

## One policy, two very different jobs

AWS Amplify Hosting serves a static React build. Your temporary check lives in the tab. Opening the handoff loads Cedar WebAssembly in a worker. Anyone can replay the decision with fictional roles, even without an account.

![Amplify hosts the guest build. A separate Node service checks private writes before PostgreSQL commits.](figures/architecture.png)

For private trips, we run two signed-in browser profiles against a local Node.js service. The service gets identity from the session and reads the actual trip from PostgreSQL. It evaluates Cedar again before a write. A browser can ask to report a change. It cannot appoint itself the holder.

In our [two-profile run](TESTING.md#what-happened-at-the-write-boundary), two attempts failed for different reasons.

| What Dev tried | What happened |
| --- | --- |
| Report using the old trip version | HTTP 409. Reload the changed trip. |
| Report using the new version with the old acceptance | HTTP 403. Read and accept the new deadline. |
| Accept the correction, then report | The owner reloaded and saw one report. |

That distinction changes the recovery button. Retrying a stale write can’t make a person agree to something new. And once the write succeeds, the app saves a receipt with the history, so a lost response doesn’t need to create another report.

## The line we took out

A passing walkthrough covers one sequence. We also wanted to know whether the policy allowed *any* well-typed report without a current acceptance.

We used [Cedar Analysis](https://aws.amazon.com/blogs/opensource/introducing-cedar-analysis-open-source-tools-for-verifying-authorization-policies) with cvc5 to look for counterexamples. Then we deliberately removed `resource.ackRevision == resource.revision` from a copy of the policy. The prover found one.

The [GitHub Actions run](https://github.com/biney25/cutoff/actions/runs/50615901340/job/156182522029) completed 242 checks across 14 request shapes, including that deliberately weakened rule. The proof covers the policy under our schema. The service still has to build the right facts, the database has to commit them together, and the traveler still has to read the original clause.

## The next twelve minutes

The next experiment we’d run is smaller than adding another integration. Give two groups different confirmations, alternate which task comes first and measure whether people catch the deadline in time. We’d also ask them who they think has confirmed the change.

A message draft, a traveler’s report and a driver’s agreement are three different things. In a foggy terminal, those are exactly the details we’d want the screen to get right.

[Try a booking](https://cutoff.amplify.app/check) · [Explore the code](https://github.com/biney25/cutoff) · [Reproduce the checks](REVIEW.md) · [Tools and credits](../THIRD_PARTY_NOTICES.md)
