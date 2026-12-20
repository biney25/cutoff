import { HOSTED } from './hosted'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { Page, Title } from './ui'

const help = [
  [
    'How do I check a delay?',
    'Add a new arrival time for your flight or train, the date and the city time zone. Paste the short lines about pickup changes, latest arrival or notice. Keep names, phone numbers and codes out. In this event build use fictional examples only. You can enter everything yourself.',
  ],
  [
    'What makes a deadline checked?',
    'A traveler confirms the action, date, time, time zone and the words that support them. A suggested value is still a draft. The arrival estimate and minutes to reach a booking are assumptions. Cutoff orders active decisions by their checked contact time, even when that comes hours before the booking.',
  ],
  [
    'What do “before” and “by” mean?',
    '“Before 17:00” closes at 17:00 sharp. “By 17:00” includes that exact instant only. For a fixed pickup, “more than 60 minutes before” is strict and “at least 60 minutes before” includes equality. Cutoff uses elapsed minutes. If the provider uses an unclear rule, check directly.',
  ],
  [
    'What if the driver tracks my flight?',
    'Tracking alone doesn’t establish that a pickup moves. Look for a specific adjustment clause and confirm the conditions, including whether the provider has your flight details. An adjusted ride needs verification. Cutoff won’t assume you missed it or estimate a replacement time.',
  ],
  [
    'How are other bookings calculated?',
    'Use the total minutes from arrival for each booking. Include exits and transfers. If a hotel depends on a ride that might fail, keep its timing conditional until you have another plan. Check-in opening time alone gives no latest arrival.',
  ],
  [
    'Does Cutoff change my booking?',
    'No. Copying only puts your draft on your clipboard. Open in WhatsApp or Open in email starts a message in your own app, and you choose the recipient and press send. Use the contact channel in your original confirmation. A traveler can report a request and track a reply. Provider approval, fare, refund and availability remain unknown. If the window passes, ask the provider about options.',
  ],
  [
    'Who is responsible when we share?',
    'The owner can assign one holder. A holder must acknowledge the exact obligation before reporting. Changed terms, a new holder or a closed window require fresh review. Sharing includes every current excerpt and retained event. No email or reminder is sent.',
  ],
  [
    'Why is the clock different in practice?',
    'The Delhi example begins at 16:48 on 19 December 2026. A saved practice trip starts with the original 17:15 landing. Only its owner can advance the simulated clock through named checkpoints. Sign-in, invitations and retention always follow real time.',
  ],
  [
    'What if the service is offline?',
    'An open example or temporary check still works with manual entry. Confirm your device clock. A stale private trip disables changes and copying until refreshed, and hides after five minutes without a successful check. There is no offline save queue.',
  ],
  [
    'How can I recover access?',
    'Use your username, one-time recovery key and a new password. Keep the replacement key somewhere private. Losing both the password and key means losing access. There is no staff reset. Sessions expire after 30 minutes without activity or 12 hours total.',
  ],
]
const privacy = [
  [
    'Temporary checks',
    'This event build is for fictional examples. Keep names, booking references, IDs, locations that identify you, payment and contact details out of the form. Automated filters can miss them. A personal check lives in this tab’s memory. Reloading or closing it loses unsaved work. The example uses fixed data.',
  ],
  [
    'Text and voice assistance',
    'Only an explicit assistance action sends the selected text or audio to the Cutoff service and then to one model provider. Whoever runs Cutoff chooses Amazon Bedrock (Amazon Nova, in the Asia Pacific Mumbai Region) or the Meta Model API for text. Voice always uses Meta. Each button names the provider it sends to. Speech is limited to 20 seconds. Check the transcript before a separate interpretation step. No saved trip history is forwarded. Cutoff does not log transcripts, prompts or messages. The provider’s own policies apply to its processing. Turning assistance off prevents future requests and cannot recall earlier ones.',
  ],
  [
    'Saving and sharing',
    'Saving keeps the reviewed trip fields, redacted excerpts, action state and up to 80 recent changes. The guest handoff stays in memory for up to ten minutes. A companion can read the entire trip and its retained history. Anyone with your unused invitation and an account can join for 30 minutes. Replace or revoke it from People.',
  ],
  [
    'Accounts on this computer',
    'Private accounts use a username and a password hash. Only digests of recovery keys, session tokens and invitations are kept. A secure cookie identifies your session. This local build stores data in PostgreSQL on the host computer. The Muse preference can be remembered on this device. There is no advertising or tracking.',
  ],
  [
    'Retention and deletion',
    'Saved trips expire 30 days after creation. Older records may remain until cleanup runs. Removing a booking removes its excerpt and current details. Earlier event times may remain. Deleting a trip removes access for both people. Leave or delete every trip before deleting an account. A past companion appears by role only. Short-lived request receipts expire after 24 hours. Copies on someone’s clipboard or in other apps are outside Cutoff.',
  ],
  [
    'What the service keeps out',
    'No email inbox, GPS, flight or train feed, document upload, payment or booking connection is used. If whoever runs this copy connects Amazon Verified Permissions, the read-only access check on practice trips also sends account and trip IDs and the trip’s access state to their AWS account, never names, terms or messages. The service keeps short-lived counters for request limits. Deadlines are based on the terms you confirm and cannot guarantee a provider’s response.',
  ],
]
export function InfoPage({ policy = false }: { policy?: boolean }) {
  return (
    <Page narrow>
      <Title
        art={policy ? 'folio' : 'map'}
        kicker="Cutoff guide"
        sub={
          policy ? 'Choose what you share, keep or remove.' : 'A quick guide to checking booking deadlines.'
        }
      >
        {policy ? 'Privacy' : 'Help'}
      </Title>
      {HOSTED && (
        <p className="hint">
          This demo uses your device clock. Accounts, shared trips and AI assistance require the local
          version. Opening WhatsApp or email passes the draft to that app. You choose whether to send it.
        </p>
      )}
      <div className="accordion">
        {(policy ? privacy : help).map(([title, body], i) => (
          <details key={title} open={i === 0}>
            <summary>
              {title}
              <ChevronDown size={18} />
            </summary>
            <p>{body}</p>
          </details>
        ))}
      </div>
      <div className="actions">
        <Link className="btn primary" to="/sample">
          Try the Delhi example <ArrowRight size={18} />
        </Link>
        <Link className="btn text" to={policy ? '/help' : '/privacy'}>
          {policy ? 'Help' : 'Privacy'}
        </Link>
      </div>
    </Page>
  )
}
