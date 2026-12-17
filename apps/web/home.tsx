import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CarFront,
  Clock3,
  FileCheck2,
  MessagesSquare,
  Mic,
  PenLine,
  PlaneLanding,
  ShieldCheck,
  Sparkles,
  SquarePen,
} from 'lucide-react'
import { blank, useApp } from './context'
import { sample, steps } from '../../packages/domain/practice'
import { rank } from '../../packages/domain/decide'

export function Home() {
  const { setGuest, guest } = useApp()
  const go = useNavigate()
  function start(input: string, voice = false, manual = false) {
    setGuest({ ...blank(), input, voice, manual })
    go('/check', { state: { screen: manual ? 'arrival' : 'setup', focus: !voice && !manual } })
  }
  const demo = rank(sample(), steps[0].ms)[0]
  const minutes = (demo.obligation!.cutoff - steps[0].ms) / 60000
  return (
    <>
      <div className="wrap hero">
        <section className="intro">
          <div className="eyebrow">
            <span className="airline">
              <PlaneLanding size={18} />
            </span>
            Travel deadline check
          </div>
          <h1 tabIndex={-1}>
            Your arrival changed.
            <br />
            What needs <em>attention first?</em>
          </h1>
          <p className="lede">
            Check your booking deadlines and draft a message while there’s still time to act.
          </p>
          <div className="composer home-composer">
            <label htmlFor="change">What changed?</label>
            <textarea
              id="change"
              rows={2}
              autoComplete="off"
              maxLength={2000}
              value={guest.input}
              placeholder="Fog delayed my flight. I’ll land in Delhi at 7 pm, but my airport pickup is booked for 6 pm…"
              onChange={(e) => start(e.target.value)}
            />
            <div className="composer-actions">
              <button type="button" className="talk" onClick={() => start('', true)}>
                <Mic size={18} />
                Speak instead
              </button>
              <button className="btn primary" onClick={() => start(guest.input)}>
                Check plans <ArrowRight size={17} />
              </button>
            </div>
          </div>
          <div className="under-composer">
            <span>
              <ShieldCheck size={16} />
              No sign-in needed. Use fictional details.
            </span>
            <button type="button" onClick={() => start('', false, true)}>
              <PenLine size={15} />
              Enter manually
            </button>
          </div>
        </section>
        <Link className="ticket" to="/sample" aria-label="Try the Delhi example">
          <div className="ticket-picture">
            <img
              src="/delhi.webp"
              width="1536"
              height="1024"
              fetchPriority="high"
              alt="A plane and a taxi near India Gate in the Delhi morning fog"
            />
          </div>
          <div className="ticket-meta">
            <span>
              <span className="orange-dot" />
              Delhi example
            </span>
            <span>19 Dec · 16:48 IST</span>
          </div>
          <div className="perforation" aria-hidden="true" />
          <div className="ticket-body">
            <div className="ticket-title">
              <span className="icon-tile">
                <CarFront size={22} />
              </span>
              <div>
                <strong>Airport pickup</strong>
                <p>Landing 19:00 · Pickup 18:00</p>
              </div>
              <span className="chip urgency">
                <Clock3 size={15} />
                {minutes} min left
              </span>
            </div>
            <p>
              Request a pickup change <b>before {demo.b.rule?.at.time}</b>.
            </p>
            <span className="ticket-link">
              Try the Delhi example <ArrowUpRight size={18} />
            </span>
          </div>
        </Link>
      </div>
      <section className="how" aria-labelledby="how">
        <div className="wrap">
          <h2 id="how">From delay to a decision</h2>
          <div className="steps">
            <div>
              <SquarePen />
              <h3>Tell us what changed</h3>
              <p>
                Type or speak your arrival estimate. Paste just the relevant lines from up to three bookings.
              </p>
            </div>
            <div>
              <FileCheck2 />
              <h3>Check the exact words</h3>
              <p>
                Review each rule beside its source. See which deadlines are coming up and which terms need a
                closer look.
              </p>
            </div>
            <div>
              <MessagesSquare />
              <h3>Decide what to send</h3>
              <p>
                Edit a short request, copy it, and use your original booking channel. Cutoff never sends it
                for you.
              </p>
            </div>
          </div>
          <div className="privacy-line">
            <Sparkles size={18} />
            <p>
              Muse is optional. You choose when to share text or audio with Meta. No flight tracking or
              automatic booking changes. <Link to="/privacy">Privacy details</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  )
}
