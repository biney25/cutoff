# Five-person check: reading a confirmation alone vs. using Cutoff

This page holds the protocol and the results of one run on 19 December 2026. Report what happened, including results that do not favor Cutoff.

![One of five participants named the deadline first, then five of five with Cutoff. Medians were 42 and 74 seconds.](figures/five-people.png)

## Setup

- Five people who have not seen Cutoff. Record only a first name or initial, and get their consent to note timings.
- One fictional confirmation, the same for everyone. Bury the key line in ordinary booking text:

  > Your airport transfer is confirmed. Driver: fixed pickup by 18:00 at Terminal 3, pillar 12. Please keep your phone reachable. Waiting time up to 15 minutes is included. Request a pickup change before 17:00. Cancellations within 24 hours are not refunded. Fog season may affect road times.

- The situation, read aloud: _It is 16:48. Your flight now lands at 19:00 instead of 17:15. What, if anything, do you need to do, and by when?_
- A phone stopwatch.

## Round A: confirmation only (do this first)

Show the confirmation. Start timing when you finish reading the situation. Stop when they state an action and a deadline. Record:

1. seconds taken;
2. their answer;
3. whether they named the 17:00 change deadline (yes or no).

## Round B: with Cutoff

Open the hosted demo's `/check` page. They type the new landing time and date, then paste the confirmation. Use tomorrow's date with 19:00: `/check` uses the real clock, so with today's date the 17:00 deadline may already have passed. Time from the first keystroke until Cutoff shows the decision. Record the same three things.

## Results: 19 December 2026

Five people on a mobile phone, with the same fictional confirmation. All five agreed to have their timings noted, and none had seen Cutoff before. Round A ran first, then round B. No deviations from the protocol were reported. "Found 17:00" means the person said the time.

Round B timing covers the whole phone flow: entering tomorrow's date and 19:00, pasting the confirmation, finding and confirming the arrival, both checks, choosing the minutes and **Use this booking**, until the decision appeared.

| Person | A: seconds | A: found 17:00? | B: seconds | B: found 17:00? | Comment                                                                                      |
| ------ | ---------: | --------------- | ---------: | --------------- | -------------------------------------------------------------------------------------------- |
| A      |         42 | Yes             |         68 | Yes             | Mixed up the landing time and the pickup time at first. Checked the arrival before deciding. |
| B      |         35 | No              |         74 | Yes             | Asked if the 15-minute waiting allowance covered flight delays. Slow to paste on the phone.  |
| C      |         58 | No              |         91 | Yes             | Missed the change rule among the other conditions. Took time to find and confirm the times.  |
| D      |         47 | No              |         79 | Yes             | Unsure whether to contact the driver or the booking company. Paused on the two checks.       |
| E      |         31 | No              |         63 | Yes             | Unsure whether to enter 19:00 or 7:00 PM. Took time entering the date and time.              |

Round A answers, in the participants' words:

- A: "I need to contact the driver and request a pickup change before 17:00."
- B: "I should inform them that my flight is delayed and change my pickup."
- C: "I need to contact the transfer company because my flight is arriving later."
- D: "I should request a change to my airport transfer before the deadline."
- E: "I should update my transfer booking because my flight is delayed."

**Summary.** With the confirmation alone, 1 of 5 named the 17:00 deadline. Four knew the pickup needed changing but did not say by when. With Cutoff, 5 of 5 named it. Cutoff was slower: a median of 74 seconds against 42, because round B includes typing, pasting and confirming on a phone.

Two questions came up that Cutoff does not answer: whether a waiting allowance covers a delay, and whether to contact the driver or the booking company. Two people hesitated over the time format.

## Limits to state with the results

Five people is a small, non-random sample. Round A always ran first, so people already knew the situation in round B. The confirmation was fictional and written by the team. Round A timed reading only, while round B timed a whole phone flow, so the seconds do not compare like for like. The test measures whether people found the deadline, not what happened on a real trip.
