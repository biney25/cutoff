import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import {
  exampleCutoffs,
  type PracticeMove,
  type PracticeReply,
  type PracticeResult,
} from '../../packages/domain/practice-handoff'
import { Button, Loading, Notice, Page } from './ui'
import { TravelArt } from './travel-art'
import './handoff.css'

function usePractice() {
  const send = useRef<(move: PracticeMove) => void>(() => {})
  const worker = useRef<Worker | null>(null)
  const [round, setRound] = useState(0)
  const [result, setResult] = useState<PracticeReply>()
  const [busy, setBusy] = useState(true)
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    let pending = false
    const stop = () => {
      clearTimeout(timer)
      worker.current?.terminate()
      worker.current = null
    }
    const fail = () => {
      if (!live) return
      stop()
      setResult({ error: true })
      setBusy(false)
    }
    try {
      const instance = new Worker(new URL('./cedar-practice.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.current = instance
      instance.onmessage = ({ data }: MessageEvent<PracticeReply>) => {
        if (!live || worker.current !== instance) return
        clearTimeout(timer)
        pending = false
        if ('error' in data) return fail()
        setResult(data)
        setBusy(false)
      }
      instance.onerror = fail
      instance.onmessageerror = fail
      send.current = (move) => {
        if (!live || pending || worker.current !== instance) return
        pending = true
        setBusy(true)
        timer = setTimeout(fail, 30000)
        instance.postMessage(move)
      }
      send.current('start')
    } catch {
      fail()
    }
    return () => {
      live = false
      stop()
    }
  }, [round])
  return {
    result,
    busy,
    move: (action: PracticeMove) => send.current(action),
    retry: () => {
      setResult(undefined)
      setRound((n) => n + 1)
    },
  }
}

function Details({ state: s, engine }: { state: PracticeResult; engine: string }) {
  return (
    <details className="panel handoff-proof">
      <summary>
        <ShieldCheck size={19} aria-hidden="true" />
        <span>How Cedar decided</span>
        <small>{engine} · on this device</small>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="handoff-proof-body">
        <dl>
          <div>
            <dt>Dev can read the trip</dt>
            <dd>{s.canRead ? 'Allow' : 'Deny'}</dd>
          </div>
          <div>
            <dt>Dev can log the request</dt>
            <dd>{s.canReport ? 'Allow' : 'Deny'}</dd>
          </div>
          <div>
            <dt>Mira can log Dev’s task</dt>
            <dd>{s.ownerCanReport ? 'Allow' : 'Deny'}</dd>
          </div>
        </dl>
        <p>
          {s.recorded ? (
            'The practice report closed this task. A second report is blocked.'
          ) : (
            <>
              Dev accepted version {s.acceptedRevision}. This is version {s.revision}. A correction requires a
              new acceptance, even if the time returns to {s.accepted}.
            </>
          )}
        </p>
        <p>
          The AWS open-source Cedar engine checks fictional roles using the same policies as the local server.
          Real trips require a server check.
        </p>
      </div>
    </details>
  )
}

export default function Handoff() {
  const { result, busy, move, retry } = usePractice()
  const state = result && 'state' in result ? result.state : null
  return (
    <Page className="example-page handoff">
      <div className="mode-strip">
        <span>
          <Clock3 size={16} aria-hidden="true" />
          Handoff practice · simulated time
        </span>
        <b>19 Dec 2026 · {state?.time ?? '16:48'} IST</b>
      </div>
      <div className="spread handoff-nav">
        <Link className="btn text" to="/sample">
          <ArrowLeft size={16} /> Delhi example
        </Link>
        <Button variant="text" onClick={() => move('start')} disabled={busy || !state}>
          <RotateCcw size={15} /> Reset handoff
        </Button>
      </div>
      <h1 tabIndex={-1}>Can Dev log the request?</h1>
      <p className="handoff-intro">
        Mira’s flight is late. Dev agreed to ask for a pickup change before 17:00. Try a different deadline.
      </p>
      {!result ? (
        <Loading label="Loading Cedar for this practice trip" />
      ) : 'error' in result ? (
        <Notice tone="warn">
          The access check couldn’t load. Practice is paused. You can still use the Delhi example.
          <Button onClick={retry} variant="text">
            Try again
          </Button>
        </Notice>
      ) : (
        state && (
          <>
            <div className="handoff-pair" aria-busy={busy}>
              <section className="handoff-ticket" aria-labelledby="handoff-mira">
                <h2 className="handoff-person" id="handoff-mira">
                  <span aria-hidden="true">M</span>Mira <small>Trip owner</small>
                </h2>
                <div className="handoff-ride">
                  <p className="micro">Delhi · Airport pickup</p>
                  <strong>Ready at 19:20</strong>
                  <span>Pickup at 18:00</span>
                  <TravelArt item="taxi" />
                </div>
                <div className="handoff-line" />
                <div className="handoff-clause">
                  <h3>Choose the change deadline</h3>
                  <div className="handoff-choices" role="group" aria-label="Pickup change deadline">
                    {exampleCutoffs.map((time) => (
                      <button
                        key={time}
                        type="button"
                        aria-pressed={state.cutoff === time}
                        disabled={busy || state.recorded}
                        onClick={() => move(time)}
                      >
                        {time}
                      </button>
                    ))}
                  </div>
                  <blockquote key={state.cutoff}>“{state.quote}”</blockquote>
                </div>
              </section>
              <section className="panel handoff-check" aria-labelledby="handoff-dev">
                <h2 className="handoff-person" id="handoff-dev">
                  <span aria-hidden="true">D</span>Dev <small>Companion</small>
                </h2>
                <div className="handoff-status" role="status" aria-atomic="true">
                  <span
                    className={'handoff-verdict ' + (state.canReport || state.recorded ? 'open' : 'held')}
                  >
                    {state.recorded ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}
                    {state.recorded
                      ? 'One practice report'
                      : state.canReport
                        ? 'Cedar allows reporting'
                        : 'Cedar blocks reporting'}
                  </span>
                  <h3 key={state.recorded ? 'done' : String(state.canReport) + state.cutoff}>
                    {state.recorded
                      ? 'Request logged once.'
                      : state.canReport
                        ? 'Accepted for ' + state.cutoff + '.'
                        : 'Accept the revised cutoff.'}
                  </h3>
                  <p>
                    {state.recorded
                      ? 'No message was sent. The driver’s response is still unknown.'
                      : state.canReport
                        ? 'Dev can log the request after contacting the driver. Mira can read the update.'
                        : state.cutoff === state.accepted
                          ? 'The original time is back, but the rule has changed twice. The old acceptance no longer applies.'
                          : 'Dev accepted ' +
                            state.accepted +
                            '. The trip is still visible, but that acceptance doesn’t cover ' +
                            state.cutoff +
                            '.'}
                  </p>
                </div>
                <div className="handoff-action">
                  {!state.recorded && (
                    <span>
                      <Clock3 size={16} aria-hidden="true" />
                      {state.left} · before {state.cutoff}
                    </span>
                  )}
                  {state.recorded ? (
                    <Button variant="secondary" onClick={() => move('start')} disabled={busy}>
                      Try again <RotateCcw size={16} />
                    </Button>
                  ) : state.canReport ? (
                    <Button disabled={busy} onClick={() => move('record')}>
                      Log a practice request <ArrowRight size={17} />
                    </Button>
                  ) : (
                    <Button disabled={busy || !state.canAccept} onClick={() => move('accept')}>
                      <Check size={17} />
                      Accept {state.cutoff} as Dev
                    </Button>
                  )}
                </div>
              </section>
            </div>
            <Details state={state} engine={result.engine} />
            <p className="hint handoff-note">Fictional travelers · No account, saved changes or messages</p>
          </>
        )
      )}
    </Page>
  )
}
