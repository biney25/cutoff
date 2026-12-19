import { HOSTED } from './hosted'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpDown, Check, ChevronDown, Mic, Sparkles } from 'lucide-react'
import { useSpace } from './workspace'
import { Back, BIcon, Button, Choice, Field, Notice, TimeFields, Title, useDirty } from './ui'
import { Speak } from './voice'
import { decide, difference, nextAction } from '../../packages/domain/decide'
import { dateTime, resolve, shortDate, type Moment, type Wall } from '../../packages/domain/time'
import { type Booking, type Decision, termsEqual } from '../../packages/domain/types'
import { command, message, muse } from './api'
import { estimate, privacyHint, safeText } from '../../packages/domain/evidence'
import { useAssist } from './assist-info'
import { transition } from '../../packages/domain/work'

function Result({ title, d, time }: { title: string; d: Decision; time: Moment }) {
  return (
    <div className={'compare-side ' + d.group}>
      <span className="micro">
        {title} · {time.time}
      </span>
      <strong>{nextAction(d)}</strong>
      <p>{d.why}</p>
      {d.margin !== undefined && <span className="chip">{difference(d)}</span>}
      {d.group === 'fits' && (
        <small>
          If you allow {d.b.minutes} min · {d.b.route}
        </small>
      )}
    </div>
  )
}
export function Compare({ switchExample }: { switchExample?: (time: string, ride: boolean) => void }) {
  const { t, plan, mode, role, now, fresh, change, pending, goto, applyLocal } = useSpace()
  const saved = plan.arrival!
  const sample = mode === 'sample'
  const { labels: ai, canText, data } = useAssist(!sample)
  const practice = sample || mode === 'practice'
  const [start, setStart] = useState({ arrival: saved, rev: t?.rev })
  const [wall, set] = useState<Wall>(saved)
  const [candidate, preview] = useState<Moment | null>(saved)
  const [speaking, speak] = useState(false),
    [note, type] = useState(''),
    [busy, pause] = useState(false)
  const [assistant, hint] = useState(''),
    [error, fail] = useState('')
  const [ride, assume] = useState(() => plan.bookings.find((b) => b.type === 'stay')?.independent ?? true)
  const controller = useRef<AbortController | null>(null)
  const stale = start.rev !== t?.rev
  const changed = !!candidate && !termsEqual(candidate, saved)
  const alternate = practice && plan.bookings.some((b) => b.type === 'stay' && b.independent !== ride)
  const dirty = useDirty(!sample && (changed || !candidate || !!note))
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (stale) {
      controller.current?.abort()
      pause(false)
    }
  }, [stale])
  function update(next: Wall) {
    controller.current?.abort()
    pause(false)
    fail('')
    hint('')
    set(next)
    preview(null)
  }
  function check(w: Wall) {
    fail('')
    try {
      preview(resolve(w))
    } catch (e) {
      fail(message(e))
    }
  }
  function quick(time: string) {
    const next = { date: saved.date, time, zone: saved.zone }
    update(next)
    check(next)
  }
  async function extract() {
    if (!safeText(note)) {
      fail(privacyHint)
      return
    }
    pause(true)
    fail('')
    const ac = new AbortController()
    controller.current = ac
    try {
      const r = await muse({ note, task: 'estimate', turn: crypto.randomUUID(), excerpts: [] }, ac.signal)
      if (ac.signal.aborted) return
      const a = r.arrival
      if (a.time) {
        update({ time: a.time, date: a.date || wall.date, zone: a.zone || wall.zone })
        hint(`Suggested by ${ai.name}. Check the date, time and zone before comparing.`)
      } else hint('Please enter the exact time, including morning or evening.')
    } catch (e) {
      if (!ac.signal.aborted) fail(message(e))
    } finally {
      if (controller.current === ac) pause(false)
    }
  }
  function compare(b: Booking) {
    const next = practice && b.type === 'stay' ? { ...b, independent: ride } : b
    const before = decide(b, saved, now)
    const after = decide(transition(b, next, saved, candidate, now), candidate, now)
    return {
      before,
      after,
      changed:
        before.group !== after.group ||
        before.headline !== after.headline ||
        before.obligation?.kind !== after.obligation?.kind,
    }
  }
  const rows = plan.bookings.map(compare).sort((a, b) => Number(b.changed) - Number(a.changed))
  function cancel() {
    controller.current?.abort()
    dirty.allow()
    goto('decisions')
  }
  function apply() {
    if (!candidate) return
    if (sample && switchExample) {
      switchExample(candidate.time, ride)
      return
    }
    if (!changed || role !== 'owner' || stale || !fresh || alternate) return
    if (t && change) change(command('/trips/' + t.id + '/arrival', { arrival: candidate }, start.rev), cancel)
    else {
      applyLocal?.({ ...plan, arrival: candidate })
      cancel()
    }
  }
  return (
    <div className="stack">
      <div>
        <Back onClick={cancel}>Cancel preview</Back>
        <Title nested kicker="Preview only" sub={`Current estimate · ${dateTime(saved)}`}>
          What if you arrive later?
        </Title>
      </div>
      {!fresh && (
        <Notice tone="warn">Local comparison of the last read. Refresh before applying changes.</Notice>
      )}
      {stale && (
        <Notice tone="warn">
          The trip changed. Your proposed time is still here.{' '}
          <Button
            variant="text"
            onClick={() => {
              setStart({ arrival: saved, rev: t?.rev })
              check(wall)
            }}
          >
            Compare with latest
          </Button>
        </Notice>
      )}
      <div className="panel stack">
        {practice && (
          <div className="actions">
            <strong>Try an arrival</strong>
            {['17:15', '19:00', '20:45'].map((time) => (
              <Button
                key={time}
                variant={wall.time === time ? 'primary' : 'secondary'}
                aria-pressed={wall.time === time}
                onClick={() => quick(time)}
              >
                {time}
              </Button>
            ))}
          </div>
        )}
        {!sample && (
          <>
            <TimeFields title="Proposed arrival" value={wall} change={update} />
            <details>
              <summary>
                {HOSTED ? 'Type an update' : 'Type or speak an update'} <ChevronDown size={17} />
              </summary>
              <div className="stack tight">
                <Field label="Your arrival update">
                  <input
                    type="text"
                    value={note}
                    placeholder="I’ll land at 7 pm"
                    onChange={(e) => {
                      controller.current?.abort()
                      pause(false)
                      type(e.target.value)
                    }}
                    maxLength={500}
                  />
                </Field>
                <div className="actions">
                  {!HOSTED && (
                    <Button
                      variant="text"
                      onClick={() => {
                        controller.current?.abort()
                        speak(true)
                      }}
                    >
                      <Mic size={17} />
                      Speak instead
                    </Button>
                  )}
                  {canText && (
                    <Button
                      variant="secondary"
                      disabled={!note.trim()}
                      busy={busy && 'Reading…'}
                      onClick={extract}
                    >
                      <Sparkles size={16} />
                      Draft with {ai.name} · sends to {ai.provider}
                    </Button>
                  )}
                  <Button
                    variant="text"
                    disabled={!note.trim()}
                    onClick={() => {
                      const local = estimate(note)
                      if (!local.time) hint('Which time? Use the 24-hour clock above.')
                      else
                        update({
                          time: local.time,
                          date: local.date || wall.date,
                          zone: local.zone || wall.zone,
                        })
                    }}
                  >
                    Find time locally
                  </Button>
                </div>
                {estimate(note).ambiguous && (
                  <div className="actions">
                    {['07:00', '19:00'].map((time) => (
                      <Button key={time} variant="soft" onClick={() => quick(time)}>
                        {time}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </details>
            {assistant && <Notice>{assistant}</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
            <Button variant={candidate ? 'secondary' : 'primary'} onClick={() => check(wall)}>
              <ArrowUpDown size={16} />
              Compare times
            </Button>
          </>
        )}
        {practice && plan.bookings.some((b) => b.type === 'stay') && (
          <Choice checked={ride} onChange={assume}>
            Assume a separate ride to the hotel
          </Choice>
        )}
        {alternate && t && (
          <p className="hint">
            This route change is a preview. To save it, edit the hotel’s allowance. Restore the original
            assumption to apply only the arrival.
          </p>
        )}
      </div>
      {candidate && !stale && (
        <>
          <div className="spread">
            <h2>Arrival comparison</h2>
            <span className="chip">
              {shortDate(candidate.date)} · {candidate.time} UTC{candidate.offset}
            </span>
          </div>
          {candidate.ms < now && (
            <Notice tone="warn">This estimate is already in the past. Check the date.</Notice>
          )}
          {rows.map(({ before, after, changed }) => (
            <article key={before.b.id} className="panel stack tight compare-pair">
              <div className="spread">
                <h3 className="row">
                  <BIcon type={before.b.type} />
                  {before.b.label}
                </h3>
                {changed && <span className="chip warning">Decision changes</span>}
              </div>
              <div className="compare-grid">
                <Result title={t ? 'Saved' : 'Current'} d={before} time={saved} />
                <ArrowRight size={18} />
                <Result key={candidate.ms} title="Preview" d={after} time={candidate} />
              </div>
              {before.b.work.accepted && (
                <small>
                  {!after.b.work.accepted
                    ? 'Acknowledgment will no longer apply.'
                    : 'Same obligation. The current acknowledgment stays.'}
                </small>
              )}
            </article>
          ))}
          {role === 'owner' ? (
            <div className="actions">
              <Button
                onClick={apply}
                busy={pending && 'Applying…'}
                disabled={!fresh || (!changed && !alternate) || (!!t && alternate)}
              >
                <Check size={17} />
                {sample ? 'Use this example' : t ? 'Apply shared arrival' : 'Use new arrival'}
              </Button>
              <Button variant="text" onClick={cancel}>
                Cancel
              </Button>
            </div>
          ) : (
            <Notice>Only the owner can apply a change. Your preview hasn’t changed the trip.</Notice>
          )}
        </>
      )}
      {!HOSTED && speaking && (
        <Speak
          unavailable={data?.voice === false}
          close={() => speak(false)}
          use={(words) => {
            type(words)
            speak(false)
          }}
        />
      )}
      {dirty.dialog}
    </div>
  )
}
