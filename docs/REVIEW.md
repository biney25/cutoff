# Review Cutoff

Use fictional details only. The examples and private trip workflow work without a provider key. Start the [local service](../README.md#run-it-locally) for saved trips or two independent accounts.

## Hosted demo, nothing to install

Open the [hosted demo](https://cutoff.amplify.app/) for steps 1 to 6. The guest build supports on-device checks, comparison, evidence and editable drafts. Saving, private trips and AI assistance require a local installation.

## One traveler, no account

1. Open the [hosted example](https://cutoff.amplify.app/sample) or [local example](http://localhost:4173/sample). Its clock is fixed at 16:48 IST on 19 December 2026. Read the pickup clause beside the decision. On a phone, open **Why this decision?**
2. Switch to **Follows flight**. The old 18:00 time no longer proves a miss. Switch back, then choose **Compare arrival** and **20:45**. Expect 21:55 at the hotel, 25 minutes late. Clear the independent ride assumption and check how the recommendation changes. Cancel the preview.
3. Open **Old Delhi tour**. A 09:00 start alone gives no change deadline. Open the sample message to see what to ask.
4. Go to the [guest check](https://cutoff.amplify.app/check) or [local check](http://localhost:4173/check). Choose **Fill example** in the hosted build to start with tomorrow’s date, or enter your own fictional terms. This route uses the real clock. Replace the date below with a future date.

```text
I land in Delhi at 19:00 on 22 Dec 2026.
Fixed pickup by 18:00. Request a pickup change before 17:00.
```

For the train version, use `My train reaches Delhi at 19:00 on 22 Dec 2026.` and `Fixed station pickup by 18:00. Request a pickup change before 17:00.` Use a future date. The expected label is _Station pickup_.

5. Choose **Find times on this device**, check the date, 19:00 and Asia/Kolkata, then **Confirm arrival**. Compare the pickup line against the 18:00 requirement and check it. Allow 20 minutes for terminal exit. Check the 17:00 change rule separately. Choose **Use this booking**.
6. Open **Prepare message** and edit the question. Copy it, or choose **Open in WhatsApp** or **Open in email**. Those open your own app with the edited text filled in, and you pick the recipient there. Cutoff sends nothing. The booking and provider status stay unchanged. Try Back with an unsaved edit, cancel the discard dialog and check that the edit remains.
7. In the local version, save only if you want to. The reviewed fields stay in this tab for up to ten minutes during sign-in. Reloading clears the unsaved transfer.

![The manual and optional assisted paths on the same intake screen](screens/check.webp)

## Guest handoff practice

From the Delhi example choose **Try the handoff**, or open [local practice](http://localhost:4173/sample?handoff=1). Dev accepted 17:00. Change the deadline to **16:55**. Under **How Cedar decided**, expect Allow for reading and Deny for both reports. Accept as Dev. Dev now has permission to log a single practice request. Try resetting and changing 17:00 to 17:10 and back. Restoring the number does not restore the acceptance.

The worker runs on-device over fictional facts. A reload starts again. Private trips still require the full service.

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

Expect 12 result groups over 14 request shapes. The solver should detect the deliberately removed deadline revision guard. The final count on 19 December was `242 checks · 0 failed`.

## Optional Amazon Verified Permissions

Run `npm run avp:setup` for a local preview of the 14 policies. No credentials are needed. If a managed policy store is already configured, the read-only practice access check also displays its decision. See [AWS setup](AWS-SETUP.md) for the optional cloud path.

## Optional assisted review

Use fictional data. In the full local app, each enabled action identifies its provider. The optional Bedrock adapter needs a supported model chosen by the operator. Meta voice transcription requires a separate credential. Review the recording before choosing to send it, then check the words and confirm the time yourself.

To test conflicting terms, keep these sentences together in one booking. Use **Edit details** if needed. Choose **What differs?** only if you want the two relevant lines compared by the named provider.

```text
Fixed pickup by 18:00. Request a pickup change before 17:00. Request a pickup change before 16:55.
```

The comparison can point out the difference. Both proposed deadlines remain unconfirmed until you remove the superseded clause, review the evidence and save.

![Real comparison of two different change times, with the conflicting booking held for review](screens/contrast.webp)

## Cleanup

In the local app, use **People** to revoke an unused link or remove the companion. Clear copied fictional data and stop the local service with Ctrl+C. The guest demo needs no account cleanup.
