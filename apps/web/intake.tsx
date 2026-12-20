import { HOSTED } from './hosted'
import { JourneyScene } from './travel-art'
import { useEffect, useRef, useState } from 'react'
import { Mic, PenLine, Sparkles, ArrowRight, ShieldCheck, FileText, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { blank, useApp, type Piece } from './context'
import { useAssist, modelLabel } from './assist-info'
import {
  Back,
  Button,
  Choice,
  Confirm,
  EventNote,
  Field,
  Notice,
  Page,
  TimeFields,
  Title,
  useDirty,
} from './ui'
import { Speak } from './voice'
import { message, muse } from './api'
import {
  clean,
  estimate,
  privacyHint,
  safeText,
  splitInput,
  suggest,
  excerptLimit,
} from '../../packages/domain/evidence'
import { DAY, DELHI, local, resolve, shortDate, type Wall } from '../../packages/domain/time'
import type { Proposal } from '../../packages/contracts/assist'

export function proposals(excerpts: string[], p?: Proposal) {
  const pieces: Piece[] = []
  const extra: string[] = []
  for (const [ref, text] of excerpts.entries()) {
    const spans = p?.candidates.filter((c) => c.ref === ref).sort((a, b) => a.start - b.start) ?? []
    if (!spans.length) {
      pieces.push({
        text,
        hint: p ? undefined : suggest(text),
        via: p ? 'Unmatched · check manually' : 'Local suggestion',
      })
      continue
    }
    let cursor = 0
    for (const span of spans) {
      const rest = clean(text.slice(cursor, span.start))
      if (rest) extra.push(rest)
      pieces.push({ text: text.slice(span.start, span.end), hint: span.hint, via: p?.model })
      cursor = span.end
    }
    const rest = clean(text.slice(cursor))
    if (rest) extra.push(rest)
  }
  return { pieces, extra }
}

export function Intake() {
  const { guest, setGuest, museOff, setMuseOff } = useApp()
  const [text, setText] = useState(guest.input)
  const [example] = useState(() => {
    const tomorrow = shortDate(local(Date.now() + DAY, DELHI).date, true)
    return (
      'My flight lands in Delhi at 19:00 on ' +
      tomorrow +
      '.\nFixed pickup by 18:00. Request a pickup change before 17:00.'
    )
  })
  const [speaking, speak] = useState(guest.voice)
  const [speech, isSpeech] = useState(guest.fromSpeech)
  const [error, fail] = useState(''),
    [reading, read] = useState(false),
    [slow, setSlow] = useState(false)
  const [reset, setReset] = useState(false)
  const [more, setMore] = useState(!!guest.intake?.snippets)
  const [snippets, setSnippets] = useState<string[]>(guest.intake?.snippets ?? [''])
  const input = useRef<HTMLTextAreaElement>(null)
  const request = useRef<AbortController | null>(null)
  const loc = useLocation()
  const go = useNavigate()
  const service = useAssist()
  const { canText: enabled, labels: ai } = service
  const dirty = useDirty(!!(text || snippets.some(Boolean)), () => setGuest(blank()))
  const parts =
    speech || more
      ? { update: clean(text), excerpts: more ? snippets.map(clean).filter(Boolean) : [], leftover: [] }
      : splitInput(text)
  const safe = [text, ...snippets].every(safeText)
  const okLength = excerptLimit(parts.update) && parts.excerpts.every(excerptLimit)
  const content = Boolean(text.trim() || parts.excerpts.length)
  useEffect(() => {
    if (loc.state?.focus) {
      const area = input.current
      area?.focus()
      area?.setSelectionRange(area.value.length, area.value.length)
    }
    return () => request.current?.abort()
  }, [loc.state])
  function cancel() {
    request.current?.abort()
    read(false)
    setSlow(false)
  }
  function next(proposal?: Proposal, manual = false) {
    const { pieces, extra } = proposals(parts.excerpts, proposal)
    const proposed = proposal?.arrival ?? estimate(parts.update)
    // Going back to edit an update replaces that attempt. Retain any older
    // unmatched words without enqueueing the same booking a second time.
    const previous = guest.intake ?? guest
    const waiting = [...previous.queue, ...pieces]
    const count = 3 - guest.plan.bookings.length
    const leftover = [
      ...previous.leftover,
      ...parts.leftover,
      ...extra,
      ...waiting.slice(count).map((p) => p.text),
    ]
    setGuest((g) => ({
      ...g,
      input: text,
      intake: { queue: previous.queue, leftover: previous.leftover, snippets: more ? snippets : undefined },
      voice: false,
      fromSpeech: speech,
      queue: waiting.slice(0, count),
      leftover,
      suggestion: proposed,
      manual,
      explanation: proposal
        ? `${modelLabel(proposal.model)} · review the suggested details`
        : manual
          ? 'Enter the details that matter.'
          : 'Local suggestions · check every field',
    }))
    dirty.allow()
    go(loc.pathname, { state: { screen: guest.plan.arrival && waiting.length ? 'review' : 'arrival' } })
  }
  async function ask() {
    if (!enabled || !safe || !content || !okLength) return
    cancel()
    const ac = new AbortController()
    request.current = ac
    read(true)
    fail('')
    const timer = setTimeout(() => {
      if (!ac.signal.aborted) setSlow(true)
    }, 2000)
    try {
      const result = await muse(
        { note: parts.update, excerpts: parts.excerpts, turn: crypto.randomUUID(), task: 'setup' },
        ac.signal,
      )
      if (!ac.signal.aborted) next(result)
    } catch (e) {
      if (!ac.signal.aborted) fail(message(e))
    } finally {
      clearTimeout(timer)
      if (request.current === ac) read(false)
    }
  }
  return (
    <Page className="entry-page check-page">
      <div className="entry-copy">
        <Title
          kicker="Temporary check · unsaved"
          sub="Describe your new arrival or paste the lines about changes and late arrivals. No account needed."
        >
          What changed?
        </Title>
        <JourneyScene kind="check" />
      </div>
      <div className="stack">
        {loc.state?.lost && (
          <Notice tone="warn">That temporary check is no longer available. Start a new one here.</Notice>
        )}
        {loc.state?.reloaded && <Notice>A temporary check clears on reload. Start again below.</Notice>}
        <div className="composer">
          <label htmlFor="draft-text">
            {speech ? 'Your edited estimate' : more ? 'Arrival update' : 'Arrival or booking terms'}
          </label>
          <textarea
            id="draft-text"
            rows={4}
            ref={input}
            value={text}
            onChange={(e) => {
              cancel()
              setText(e.target.value)
            }}
            maxLength={more || speech ? 500 : 2000}
            placeholder={example}
          />
          <div className="composer-actions">
            {HOSTED && !text && !more && !speech && !snippets.some(Boolean) && (
              <Button
                variant="text"
                onClick={() => {
                  cancel()
                  fail('')
                  setText(example)
                  input.current?.focus()
                }}
              >
                <PenLine size={17} /> Fill example
              </Button>
            )}
            {!HOSTED && (
              <Button
                variant="text"
                onClick={() => {
                  cancel()
                  speak(true)
                }}
              >
                <Mic size={17} />
                Speak instead
              </Button>
            )}
            <Button
              variant="text"
              onClick={() => {
                cancel()
                if (more) {
                  const merged = [text, ...snippets].filter((v) => v.trim()).join('\n')
                  if (merged.length > 2000 || (speech && snippets.some(Boolean))) {
                    fail(
                      speech
                        ? 'Keep spoken estimates separate from written terms. Clear the extra excerpts to switch.'
                        : 'There is too much to combine. Shorten the excerpts first.',
                    )
                    return
                  }
                  setText(merged)
                  setSnippets([''])
                }
                fail('')
                setMore(!more)
              }}
            >
              <FileText size={17} />
              {more ? 'One text box' : 'Paste terms separately'}
            </Button>
          </div>
        </div>
        {more && (
          <div className="stack tight">
            {snippets.map((v, i) => (
              <Field key={i} label={`Booking excerpt ${i + 1}`} hint={`${Array.from(v).length}/500`}>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={v}
                  onChange={(e) => {
                    cancel()
                    setSnippets(snippets.map((s, n) => (i === n ? e.target.value : s)))
                  }}
                />
              </Field>
            ))}
            {snippets.length < 3 && (
              <Button variant="text" onClick={() => setSnippets([...snippets, ''])}>
                Add another excerpt
              </Button>
            )}
          </div>
        )}
        <EventNote />
        {!safe && <Notice tone="error">{privacyHint}</Notice>}
        {!okLength && (
          <Notice tone="warn">
            Keep the update and each excerpt under 500 characters. You can separate the terms above.
          </Notice>
        )}
        {parts.leftover.length > 0 && (
          <Notice tone="warn">
            {parts.leftover.length} extra or long excerpt(s) will stay in this tab for review. They won’t be
            sent to {ai.provider}.
          </Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {reading && (
          <Notice>
            Reading your terms… {slow && 'You can enter details now without waiting.'}{' '}
            <Button variant="text" onClick={cancel}>
              Cancel
            </Button>
          </Notice>
        )}
        <div className="intake-options stack">
          {enabled ? (
            <>
              <div className="actions">
                <Button busy={reading && 'Reading…'} disabled={!content || !safe || !okLength} onClick={ask}>
                  <Sparkles size={18} />
                  Draft with {ai.name} · sends to {ai.provider}
                </Button>
                <Button
                  variant="secondary"
                  disabled={!safe}
                  onClick={() => {
                    cancel()
                    next(undefined, true)
                  }}
                >
                  <PenLine size={17} />
                  Enter myself
                </Button>
              </div>
              <p className="hint">
                {ai.name} receives only your update and up to three excerpts. Suggestions need your review.
                Typing alone sends nothing.
              </p>
            </>
          ) : (
            <>
              {content && (
                <Button disabled={!safe || !okLength} onClick={() => next()}>
                  Find times on this device <ArrowRight size={16} />
                </Button>
              )}
              <Button
                variant={content ? 'text' : 'primary'}
                disabled={!safe}
                onClick={() => next(undefined, true)}
              >
                Enter details <ArrowRight size={17} />
              </Button>
              <p className="hint">
                {HOSTED
                  ? 'Edit the example or enter your own fictional details. This check stays in your browser.'
                  : museOff
                    ? 'Assistance is off on this device.'
                    : service.isLoading
                      ? 'Checking whether assistance is available…'
                      : 'Assistance is unavailable. Manual entry works without it.'}
              </p>
            </>
          )}
          {enabled && content && (
            <Button
              variant="text"
              disabled={!safe || !okLength}
              onClick={() => {
                cancel()
                next()
              }}
            >
              Find times on this device <ArrowRight size={16} />
            </Button>
          )}
          {!HOSTED && (
            <Choice
              checked={!museOff}
              onChange={(v) => {
                cancel()
                setMuseOff(!v)
              }}
            >
              Offer AI assistance on this device
            </Choice>
          )}
        </div>
        <div className="spread">
          <p className="fine">
            <ShieldCheck size={16} />
            Reloading clears your unsaved check.
          </p>
          <Button variant="text" onClick={() => setReset(true)}>
            Start over
          </Button>
        </div>
      </div>
      {dirty.dialog}
      {reset && (
        <Confirm
          title="Clear this check?"
          cancel={() => setReset(false)}
          confirm={() => {
            cancel()
            setGuest(blank())
            setSnippets([''])
            setMore(false)
            isSpeech(false)
            setText('')
            fail('')
            setReset(false)
          }}
        >
          <p>Your unsaved terms and estimates will be lost.</p>
        </Confirm>
      )}
      {!HOSTED && speaking && (
        <Speak
          close={() => {
            speak(false)
            setGuest((g) => ({ ...g, voice: false }))
          }}
          unavailable={service.data?.voice === false}
          use={(words) => {
            isSpeech(true)
            setText((prev) => [prev, words].filter(Boolean).join('\n'))
            speak(false)
            setGuest((g) => ({ ...g, voice: false }))
            input.current?.focus()
          }}
        />
      )}
    </Page>
  )
}

export function ArrivalForm() {
  const { guest, setGuest } = useApp()
  const { plan, queue, suggestion: s } = guest
  const [place, name] = useState(s?.place ?? plan.place)
  const [wall, set] = useState<Wall>({
    time: s?.time || plan.arrival?.time || '',
    date: s?.date || plan.arrival?.date || '',
    zone: s?.zone || plan.arrival?.zone || '',
  })
  const [error, fail] = useState('')
  const [dirty, mark] = useState(false)
  const confirm = useDirty(dirty)
  const { pathname } = useLocation()
  const go = useNavigate()
  function exit(skip = false) {
    if (!safeText(place)) {
      fail(privacyHint)
      return
    }
    try {
      const arrival = skip ? null : resolve(wall)
      setGuest((g) => ({
        ...g,
        suggestion: undefined,
        plan: { ...g.plan, arrival, baseline: g.plan.baseline ?? arrival, place: clean(place) },
      }))
      confirm.allow()
      go(pathname, {
        state: { screen: queue.length ? 'review' : plan.bookings.length ? 'decisions' : 'bookings' },
      })
    } catch (e) {
      fail(message(e))
    }
  }
  function update(next: Wall) {
    mark(true)
    set(next)
  }
  const today = () => {
    try {
      return local(Date.now(), wall.zone || DELHI).date
    } catch {
      return ''
    }
  }
  return (
    <Page narrow>
      <Back onClick={() => go(pathname, { state: { screen: 'setup' } })}>Your update</Back>
      <Title art="paper" kicker="Temporary check · unsaved" sub={guest.explanation}>
        When will you arrive?
      </Title>
      <div className="stack">
        {(guest.input || guest.intake?.snippets?.some(Boolean)) && (
          <details className="panel original" open>
            <summary>
              Your words <X size={16} />
            </summary>
            <blockquote>
              {[guest.input, ...(guest.intake?.snippets ?? [])].filter(Boolean).join('\n')}
            </blockquote>
          </details>
        )}
        {queue.length > 0 && (
          <Notice>
            {queue.length} booking {queue.length === 1 ? 'excerpt is' : 'excerpts are'} ready for review.
            Nothing is checked yet.
          </Notice>
        )}
        <section className="panel stack">
          {error && <Notice tone="error">{error}</Notice>}
          {s?.ambiguous && (
            <div className="stack tight">
              <strong>Which seven did you mean?</strong>
              <div className="actions">
                {['07:00', '19:00'].map((t) => (
                  <Button variant="secondary" key={t} onClick={() => update({ ...wall, time: t })}>
                    {t}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <TextFieldPlace
            value={place}
            change={(s) => {
              name(s)
              mark(true)
            }}
          />
          <TimeFields title="New arrival estimate" label="Arrival" value={wall} change={update} />
          <div className="actions">
            {wall.zone !== DELHI && (
              <Button variant="soft" onClick={() => update({ ...wall, zone: DELHI })}>
                India · Asia/Kolkata
              </Button>
            )}
            {wall.zone && today() && (
              <Button variant="soft" onClick={() => update({ ...wall, date: today() })}>
                Today in this zone
              </Button>
            )}
          </div>
          <p className="hint">
            You can type 7 PM or 19:00. Confirm the full date and city time zone. A past estimate won’t move
            to tomorrow automatically.
          </p>
          <div className="actions">
            <Button onClick={() => exit()}>
              Confirm arrival <ArrowRight size={16} />
            </Button>
            <Button variant="text" onClick={() => exit(true)}>
              I don’t know yet
            </Button>
          </div>
        </section>
      </div>
      {confirm.dialog}
    </Page>
  )
}
function TextFieldPlace({ value, change }: { value: string; change: (v: string) => void }) {
  return (
    <Field label="Arrival city" hint="Optional for a quick check.">
      <input maxLength={60} placeholder="Delhi" value={value} onChange={(e) => change(e.target.value)} />
    </Field>
  )
}
