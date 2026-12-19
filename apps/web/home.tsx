import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Start, SymbolIcon } from './shell'
import { sample, steps } from '../../packages/domain/practice'
import { decide } from '../../packages/domain/decide'
import { MINUTE } from '../../packages/domain/time'
import { atMinute, useStoryMotion } from './story-motion'

// The landing narrative uses the same fixture and elapsed-time logic as the interactive example.
const incident = sample(),
  earlier = sample('17:15'),
  clock = steps[0]
const [pickup, hotel, tour] = incident.bookings
const initial = decide(earlier.bookings[0], earlier.arrival, clock.ms).ready!
const delayed = decide(pickup, incident.arrival, clock.ms).ready!
const stay = decide(hotel, incident.arrival, clock.ms).ready!
const cutoff = pickup.rule!.at
const left = (cutoff.ms - clock.ms) / MINUTE
const time = (value: string) => value + ' IST'
const percent = (n: number) => atMinute(n) * 100 + '%'
const label = (value: string) => <SymbolIcon name={value} />
const asset = (name: string) => '/story/' + name + '.webp'

function Actions() {
  return (
    <div className="story-actions">
      <Start primary />
      <Link to="/sample" className="story-link">
        Try the Delhi example
      </Link>
    </div>
  )
}
function Hero() {
  return (
    <section aria-labelledby="hero-headline" className="story-hero">
      <img
        className="story-city"
        src={asset('delhi-fog')}
        fetchPriority="high"
        width="1376"
        height="768"
        alt="India Gate in the warm haze of a Delhi winter evening"
      />
      <div className="story-veil" aria-hidden="true" />
      <div className="story-haze" aria-hidden="true" />
      <div className="story-travel" aria-hidden="true">
        <img src={asset('pass')} alt="" />
        <img src={asset('bag')} alt="" />
      </div>
      <div className="story-width">
        <div className="story-intro">
          <h1 id="hero-headline" tabIndex={-1}>
            Your flight is late.
            <br />
            What needs action?
          </h1>
          <p>See which booking deadlines still hold and what to do next.</p>
          <Actions />
          <a className="story-scroll" href="#pinned-scene">
            Scroll to see how it works {label('south')}
          </a>
        </div>
      </div>
    </section>
  )
}
function Flight() {
  return (
    <section aria-label="Flight delay" className="story-layer story-flight">
      <h2>Delhi. One flight delayed.</h2>
      <div className="story-runway">
        <img
          className="runway-photo"
          src={asset('runway')}
          alt="Amber lights on the runway in Delhi fog"
          width="1376"
          height="768"
        />
        <img
          className="runway-aircraft"
          src={asset('flight')}
          alt="A passenger plane climbs into the fog"
          width="1056"
          height="332"
        />
        <div className="runway-haze" aria-hidden="true" />
        <div className="runway-caption">
          <p>
            Landing shifts from {incident.baseline!.time} to {time(incident.arrival!.time)}.
          </p>
          <div>
            <div>
              <span>Original landing</span>
              <del>{incident.baseline!.time}</del>
            </div>
            {label('arrow_forward')}
            <div>
              <span>Updated landing</span>
              <strong>{incident.arrival!.time}</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Axis({
  start,
  setStart,
}: {
  start: 'early' | 'late' | 'moving'
  setStart: (v: 'early' | 'late') => void
}) {
  const heading =
    start === 'moving'
      ? 'Ready at ' + initial.time + ' → ' + delayed.time + '.'
      : 'Ready outside at ' + (start === 'early' ? initial.time : delayed.time) + '.'
  return (
    <section aria-label="Terminal exit" className="story-layer story-axis">
      <div className="axis-title">
        <div>
          <small>Landing + {pickup.minutes}-minute terminal exit</small>
          <h2>{heading}</h2>
        </div>
        <div className="axis-switch" role="group" aria-label="Choose terminal exit estimate">
          <button type="button" aria-pressed={start === 'early'} onClick={() => setStart('early')}>
            Original ({initial.time})
          </button>
          <button type="button" aria-pressed={start === 'late'} onClick={() => setStart('late')}>
            Delayed ({delayed.time})
          </button>
        </div>
      </div>
      <div className="axis-body">
        <div className="axis-values">
          <div>
            <span>Deadline to request a change</span>
            <b>{cutoff.time}</b>
            <p>
              {left} minutes left as of {clock.time}
            </p>
          </div>
          <div>
            <span>Fixed pickup</span>
            <b>{pickup.required!.time}</b>
            <p>Airport pickup</p>
          </div>
          <div>
            <span>Hotel arrival by</span>
            <b>{hotel.required!.time}</b>
            <p>Notify before {hotel.rule!.at.time} if later</p>
          </div>
        </div>
        <div
          className="axis-line"
          style={
            {
              '--cutoff': percent(30),
              '--origin': percent(65),
              '--pickup': percent(90),
              '--hotel': percent(300),
            } as React.CSSProperties
          }
        >
          <div className="axis-rail" />
          <i className="axis-node node-deadline" />
          <i className="axis-node node-origin" />
          <i className="axis-node node-driver" />
          <i className="axis-node node-hotel" />
          <div className="axis-marker">
            <span className="marker-label">
              {start === 'moving'
                ? 'Ready time'
                : 'Ready outside: ' + (start === 'early' ? initial.time : delayed.time)}
              <span> · Past 18:00</span>
            </span>
          </div>
          <div className="axis-objects" aria-hidden="true">
            <img alt="" className="axis-taxi" src={asset('taxi')} />
            <img alt="" className="axis-key" src={asset('key')} />
            <img alt="" className="axis-bag" src={asset('bag')} />
          </div>
        </div>
        <div className="axis-times">
          {['16:48 now', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00 IST'].map((x, i) => (
            <span key={x} style={{ left: i === 0 ? 0 : i === 6 ? 'auto' : percent(60 * i - 30) }}>
              {x}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
function Deadline() {
  const [show, toggle] = useState(false)
  return (
    <section className="story-layer story-deadline" aria-label="Request window">
      <div className="story-car" aria-hidden="true">
        <img alt="" className="car-pass" src={asset('pass')} />
        <img alt="" className="car-case" src={asset('bag')} />
        <img alt="" className="car-main" src={asset('taxi')} />
      </div>
      <div className="deadline-lede">
        {cutoff.time} is the deadline to request a change · {left} minutes left as of {time(clock.time)}
      </div>
      <div className="giant-time" aria-hidden="true">
        {cutoff.time}
      </div>
      <h2>Request a pickup change before {cutoff.time}.</h2>
      <div className="fact-door">
        <button
          type="button"
          className="story-link"
          onClick={() => toggle(!show)}
          aria-expanded={show}
          aria-controls="pickup-evidence"
        >
          {show ? 'Hide' : 'Show'} exact pickup lines &amp; assumption {label('expand_more')}
        </button>
        {show && (
          <blockquote id="pickup-evidence">
            <p>“{pickup.requiredQuote}”</p>
            <p>“{pickup.rule!.quote}”</p>
            <small>
              Assumes a {pickup.minutes}-minute terminal exit. Originally ready {initial.time}, now ready{' '}
              {delayed.time}.
            </small>
          </blockquote>
        )}
      </div>
    </section>
  )
}

function DelayStory({
  start,
  choose,
}: {
  start: 'early' | 'late' | 'moving'
  choose: (v: 'early' | 'late') => void
}) {
  return (
    <section id="pinned-scene" aria-label="Delhi fog delay sequence" className="story-track" tabIndex={-1}>
      <div className="story-stage story-width">
        <div className="story-clock">
          <div>
            <span>Fictional Delhi example · 19 Dec</span>
            <strong>Now: {time(clock.time)}</strong>
          </div>
          <a href="#outcomes">Skip to outcomes ↓</a>
        </div>
        <div className="story-scenes">
          <Flight />
          <div className="story-transfer" aria-hidden="true">
            <img src={asset('pass')} alt="" />
            <div>
              <strong>+{pickup.minutes} min</strong>
              <span>to leave the terminal</span>
            </div>
            <img src={asset('bag')} alt="" />
          </div>
          <Axis start={start} setStart={choose} />
          <Deadline />
          <svg aria-hidden="true" className="story-bridge">
            <path fill="none" strokeLinecap="round" />
            {[0, 1, 2, 3].map((n) => (
              <circle key={n} />
            ))}
          </svg>
        </div>
        <div className="story-cue">
          <span>Scroll to step through the delay · Now fixed at {time(clock.time)}</span>
          <span>19 Dec · Fictional example</span>
        </div>
      </div>
    </section>
  )
}

function Outcomes() {
  const [show, toggle] = useState(false)
  const items = [
    {
      label: 'Airport pickup',
      art: 'taxi',
      text: `Ready at ${time(delayed.time)} (+${pickup.minutes} min terminal exit). Misses fixed ${pickup.required!.time} pickup. ${left} minutes left as of ${clock.time}.`,
      result: `Request a pickup change before ${cutoff.time}`,
    },
    {
      label: 'Hotel',
      art: 'key',
      text: `Projected arrival ${time(stay.time)}, only with a separate ride from the airport.`,
      result: `Still on track (est. ${stay.time})`,
    },
    {
      label: tour.label,
      art: 'camera',
      text: 'Starts 09:00 on 20 Dec. Supplied confirmation doesn’t include change terms.',
      result: 'Terms unknown',
    },
  ]
  return (
    <section id="outcomes" tabIndex={-1} aria-labelledby="outcomes-title" className="story-results">
      <div className="story-width">
        <h2 id="outcomes-title">One booking needs action.</h2>
        <div className="result-list">
          {items.map((item, i) => (
            <article key={item.art} className="result-row">
              <div>
                <h3>{item.label}</h3>
                <p>{item.text}</p>
                {i === 1 && (
                  <>
                    <button
                      type="button"
                      className="story-link"
                      aria-controls="hotel-evidence"
                      aria-expanded={show}
                      onClick={() => toggle(!show)}
                    >
                      {show ? 'Hide' : 'Show'} booking line &amp; assumption
                    </button>
                    {show && (
                      <small id="hotel-evidence">
                        “{hotel.requiredQuote} or {hotel.rule!.quote}” · A separate ride and terminal exit
                        take {hotel.minutes} minutes in total.
                      </small>
                    )}
                  </>
                )}
              </div>
              <img alt="" loading="lazy" src={asset(item.art)} />
              <strong>{item.result}</strong>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
const example = `My flight is delayed. I expect to be ready around ${delayed.time} Delhi time. Could you move my ${pickup.required!.time} pickup and confirm any change in fare?`
function Draft() {
  const [draft, edit] = useState(example)
  const [state, announce] = useState<'idle' | 'copied' | 'manual'>('idle')
  const editor = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => announce('idle'), 3600)
    return () => clearTimeout(timer)
  }, [state])
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft)
      announce('copied')
    } catch {
      editor.current?.focus()
      editor.current?.select()
      announce('manual')
    }
  }
  return (
    <section className="story-draft" aria-labelledby="draft-title">
      <div className="story-width">
        <div>
          <h2 id="draft-title">One message. Before the cutoff.</h2>
          <p>
            Edit and copy the draft, then send it in your original booking channel. Cutoff never sends, tracks
            live flights or trains, or rebooks automatically.
          </p>
          <Actions />
        </div>
        <div className="draft-form">
          <div>
            <label htmlFor="draft-message">Example draft for airport pickup</label>
            <span>Editable</span>
          </div>
          <textarea
            ref={editor}
            id="draft-message"
            rows={4}
            value={draft}
            maxLength={750}
            onChange={(e) => {
              edit(e.target.value)
              announce('idle')
            }}
            autoComplete="off"
            spellCheck={false}
          />
          <div>
            <span role="status">
              {state === 'manual'
                ? 'Selected. Copy the text manually.'
                : state === 'copied'
                  ? 'Copied. Nothing was sent.'
                  : 'Copy and send in your original booking channel'}
            </span>
            <button type="button" className="story-copy" disabled={!draft.trim()} onClick={copy}>
              {label('content_copy')}
              {state === 'copied' ? 'Copied draft' : 'Copy draft'}
            </button>
          </div>
          <img className="draft-plane" src={asset('paper')} loading="lazy" aria-hidden="true" alt="" />
        </div>
      </div>
    </section>
  )
}
export function Home() {
  const ref = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState<'early' | 'late' | 'moving'>('late')
  const choose = useStoryMotion(ref, setStart)
  return (
    <div className="story story-root" ref={ref}>
      <Hero />
      <DelayStory start={start} choose={choose} />
      <Outcomes />
      <Draft />
    </div>
  )
}
