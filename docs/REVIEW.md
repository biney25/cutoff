# Review Cutoff

Start the service with the [local setup](../README.md#run-it-locally). Use synthetic details only. The app works without a provider key.

## Hosted demo, nothing to install

Open the [hosted demo](https://AMPLIFY_URL) on AWS Amplify Hosting. Steps 1 to 6 below work there exactly as on a local install, without an account. Accounts, private trips and AI assistance say _Available in the local version_ and link to the setup steps.

## One traveler, no account

1. Open [the example](http://localhost:4173/sample). The clock is fixed at 16:48 IST on 19 December 2026. Read the pickup clause beside the decision. On a phone, open **Why this decision?**
2. Switch to **Follows flight**. The old 18:00 time no longer proves a miss. Switch back, then choose **Compare arrival** and **20:45**. Expect 21:55 at the hotel, 25 minutes late. Clear the independent ride assumption and check how the recommendation changes. Cancel the preview.
3. Open **Old Delhi tour**. A 09:00 start alone gives no change deadline. Open the sample message to see what to ask.
4. Go to [Check my trip](http://localhost:4173/check). Paste the lines below, replacing the date with an upcoming one. This route uses real time.

```text
I land in Delhi at 19:00 on 19 Dec 2026.
Fixed pickup by 18:00. Request a pickup change before 17:00.
```

To try a late train instead, replace the first line with `Train late by 4 hours. Reaching New Delhi at 19:00 on 19 Dec 2026.` and say the pickup is at the railway station. Cutoff reads the same arrival and labels the booking _Station pickup_.

5. Choose **Find times on this device**, check the date, 19:00 and Asia/Kolkata, then **Confirm arrival**. Compare the pickup line against the 18:00 requirement and check it. Allow 20 minutes for terminal exit. Check the 17:00 change rule separately. Choose **Use this booking**.
6. Open **Prepare message** and edit the question. Copy it, or choose **Open in WhatsApp** or **Open in email**. Those open your own app with the edited text filled in, and you pick the recipient there. Cutoff sends nothing. The booking and provider status stay unchanged. Try Back with an unsaved edit, cancel the discard dialog and check that the edit remains.
7. Save only if you want to. The reviewed fields stay in this tab for up to ten minutes through sign-in. An explicit save is still needed. Reloading loses the unsaved transfer.

![The manual and optional assisted paths on the same intake screen](screens/check.webp)

## Two people, one correction

Use two browser profiles on the same computer. Regular and private windows work if their cookies are independent. Two ordinary tabs share a session. Register a different local username in each profile. Use a new password made for this test. Store the one-time recovery key privately. Keep both windows visible when checking automatic refresh.

| Step | Owner                                                                                                                                                                      | Companion                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In **Trips**, save a practice trip. It begins at the original 17:15 landing.                                                                                               | Remain signed in to the other profile.                                                                                                                              |
| 2    | Choose **Compare arrival**, **19:00**, then **Apply shared arrival**.                                                                                                      |                                                                                                                                                                     |
| 3    | Open **People**, review the scope, consent and create a link. Copy it privately.                                                                                           | Open the link in the second profile. Read the scope and join. The fragment is removed from the address bar.                                                         |
| 4    | Refresh **Decisions**, assign the pickup to the companion, then advance to 16:50.                                                                                          | Refresh, choose **I’ll handle it**, and accept the 17:00 deadline.                                                                                                  |
| 5    | Refresh, advance to 16:51, then open **Why this decision?** and **Edit booking terms**. Load the 16:55 correction. Check the requirement and action separately, then save. | Refresh. Check that four minutes remain. Open the pickup details and **View access check**. The policy should show _Report · Deny_.                                 |
| 6    | Watch for the updated status.                                                                                                                                              | Select **Review new deadline**, then accept 16:55. The policy now shows _Report · Allow_. A permission check writes nothing.                                        |
| 7    |                                                                                                                                                                            | Prepare and copy the request. Return to the booking. In this fictional trip only, choose **Record what happened**, **I requested a change** and **Confirm report**. |
| 8    | Reload. Look for _Waiting for reply_ and _Provider status unknown_. In **History**, inspect the report reference and the superseded acceptance.                            | Check the same status. A second report should be unavailable.                                                                                                       |

![One history entry for the report and the same version on the owner’s read](screens/receipt.webp)

The 409 and 403 refusals in the video came from controlled API calls. The normal UI blocks these actions. Run `npm test` to exercise both refusals, the unchanged revision, receipt replay and independent read against fresh PostgreSQL and Cedar instances. References differ on every run.

## Proofs of the access rules

The Cedar Analysis proofs need no account. Open the repository's **Actions** tab and read the latest _Cedar Analysis proofs_ job, or run them yourself with Rust and [cvc5 1.3.1](https://github.com/cvc5/cvc5/releases/tag/cvc5-1.3.1):

```sh
CVC5=/path/to/cvc5 npm run prove
```

Expect 12 results and `0 failed`. The last line, _Removing the revision check … is caught_, shows the prover finds a real bug when one is introduced.

## Optional Amazon Verified Permissions

This needs your own AWS account. Create an IAM user with the `AmazonVerifiedPermissionsFullAccess` managed policy, put its access key in the terminal, then run `AWS_REGION=ap-south-1 npm run avp:setup` and start Cutoff with the printed `CUTOFF_AVP_STORE`. In steps 5 and 6 of the two-person walkthrough, **View access check** shows a second line from Amazon Verified Permissions. It should read _Deny · matches local Cedar_ before the new acceptance and _Allow · matches local Cedar_ after it. In the AWS console, the policy store in Asia Pacific (Mumbai) lists the same 14 rules in the `Cutoff` namespace.

## Optional assisted review

Only use funded private credentials and fictional data. With `CUTOFF_TEXT_PROVIDER=bedrock`, text goes to Amazon Nova 2 Lite on Bedrock and the buttons say **Draft with Nova · sends to Amazon Bedrock**. Otherwise they say **Draft with Muse · sends to Meta**. Either button explicitly transmits the update and selected excerpts. Voice always uses Meta. For a spoken estimate, stop recording, choose whether to send the clip and correct the words before using them. Try “seven” without am or pm. Confirm the intended time yourself.

To test conflicting terms, keep these sentences together in one booking. Use **Edit details** if needed. Choose **What differs?** only if you want the two relevant lines compared by the named provider.

```text
Fixed pickup by 18:00. Request a pickup change before 17:00. Request a pickup change before 16:55.
```

The comparison can point out the difference. Both proposed deadlines remain unconfirmed until you remove the superseded clause, review the evidence and save.

![Real comparison of two different change times, with the conflicting booking held for review](screens/contrast.webp)

## Cleanup

If you set up Verified Permissions, delete its policy store and deactivate the access key afterwards. Use **People** to revoke an unused link or remove the companion. A removed companion loses access. In trip settings delete the owner's test trip, then remove each test account if desired. Clear any fictional invitation or copied text from the clipboard. Stop the local server with Ctrl+C.
