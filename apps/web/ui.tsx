import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
  type FormEvent,
} from 'react'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Check,
  Copy,
  LoaderCircle,
  Mail,
  MessageCircle,
  Info,
  ShieldCheck,
  TriangleAlert,
  X,
} from 'lucide-react'
import { TravelArt, type TravelItem } from './travel-art'
import { LOCAL_GUIDE } from './hosted'
import { clocks } from '../../packages/domain/evidence'
import { choices, local, shortDate, type Moment, type Wall } from '../../packages/domain/time'
import { ApiError, message, Uncertain, commit, reconcile, type Pending, type Update } from './api'

export const categoriesUI = { transfer: 'Pickup', stay: 'Stay', activity: 'Activity', other: 'Other' }
export { BookingArt as BIcon } from './travel-art'
export function Notice({
  children,
  tone = 'info',
}: {
  children: ReactNode
  tone?: 'error' | 'info' | 'success' | 'warn'
}) {
  const Icon = { error: AlertCircle, warn: TriangleAlert, info: Info, success: Check }[tone]
  return (
    <div className={'notice ' + tone} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={19} />
      <div>{children}</div>
    </div>
  )
}
export function Loading({ label = 'Loading trip' }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" />
      {label}
      <div className="skeleton" />
      <div className="skeleton short" />
    </div>
  )
}
export function Page({
  children,
  narrow = false,
  className = '',
}: {
  children: ReactNode
  narrow?: boolean
  className?: string
}) {
  return <div className={'wrap page ' + (narrow ? 'narrow ' : '') + className}>{children}</div>
}
export function Button({
  children,
  busy,
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<'button'> & {
  busy?: string | false
  variant?: 'primary' | 'secondary' | 'text' | 'danger' | 'soft' | 'icon'
}) {
  return (
    <button
      type="button"
      className={'btn ' + variant + ' ' + className}
      {...props}
      disabled={!!busy || props.disabled}
      aria-busy={!!busy}
    >
      {busy ? (
        <>
          <LoaderCircle className="spin" size={18} />
          {busy}
        </>
      ) : (
        children
      )}
    </button>
  )
}
export function Back({ to, onClick, children }: { to?: string; onClick?: () => void; children: ReactNode }) {
  const body = (
    <>
      <ArrowLeft size={17} />
      {children}
    </>
  )
  return to ? (
    <Link className="back" to={to}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className="back">
      {body}
    </button>
  )
}
export function Title({
  kicker,
  children,
  sub,
  action,
  art,
  nested = false,
}: {
  art?: TravelItem
  nested?: boolean
  kicker?: ReactNode
  children: ReactNode
  sub?: ReactNode
  action?: ReactNode
}) {
  return (
    <header className={'page-title' + (art ? ' has-art' : '')}>
      <div>
        {kicker && <div className="eyebrow">{kicker}</div>}
        {nested ? (
          <h2 className="section-heading" tabIndex={-1}>
            {children}
          </h2>
        ) : (
          <h1 tabIndex={-1}>{children}</h1>
        )}
        {sub && <div className="lede">{sub}</div>}
      </div>
      {art && <TravelArt item={art} />}
      {action && <div className="actions">{action}</div>}
    </header>
  )
}
export function EventNote() {
  return (
    <p className="hint row note">
      <ShieldCheck size={16} />
      Use fictional details only. Remove names, IDs and contact information.
    </p>
  )
}

export function Modal({
  title,
  children,
  close,
  locked = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    const previous = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) close()
      }}
    >
      <div className="modal-head">
        <h2 id={id}>{title}</h2>
        {!locked && (
          <Button variant="icon" aria-label="Close" onClick={close}>
            <X size={20} />
          </Button>
        )}
      </div>
      {children}
    </dialog>
  )
}
export function Confirm({
  title,
  children,
  confirm,
  cancel,
  accept = 'Discard',
  danger = true,
}: {
  title: string
  children: ReactNode
  confirm: () => void
  cancel: () => void
  accept?: string
  danger?: boolean
}) {
  return (
    <Modal title={title} close={cancel}>
      <div className="stack">
        {children}
        <div className="actions end">
          <Button variant="secondary" onClick={cancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={confirm}>
            {accept}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
export function useDirty(
  dirty: boolean,
  onDiscard?: () => void,
  copy?: { title: string; description: string },
) {
  const bypass = useRef(false)
  const blocker = useBlocker(() => dirty && !bypass.current)
  useEffect(() => {
    if (!dirty) return
    function leaving(e: BeforeUnloadEvent) {
      if (!bypass.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', leaving)
    return () => window.removeEventListener('beforeunload', leaving)
  }, [dirty])
  return {
    allow: () => {
      bypass.current = true
      setTimeout(() => {
        bypass.current = false
      }, 50)
    },
    dialog:
      blocker.state === 'blocked' ? (
        <Confirm
          title={copy?.title ?? 'Discard changes?'}
          cancel={() => blocker.reset()}
          confirm={() => {
            onDiscard?.()
            blocker.proceed()
          }}
        >
          <p>{copy?.description ?? 'Leaving now will discard unsaved changes to this form.'}</p>
        </Confirm>
      ) : null,
  }
}
export function CopyButton({
  text,
  label = 'Copy',
  success = 'Copied.',
  disabled = false,
  onCopied,
}: {
  text: string
  label?: string
  success?: string
  disabled?: boolean
  onCopied?: () => void
}) {
  const [state, setState] = useState<'saved' | 'manual' | 'ready'>('ready')
  const selection = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    setState('ready')
  }, [text, disabled])
  useEffect(() => {
    if (state === 'manual') selection.current?.select()
  }, [state])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('saved')
      onCopied?.()
    } catch {
      setState('manual')
    }
  }
  return (
    <div className="stack tight">
      <Button onClick={copy} disabled={disabled || !text.trim()}>
        <Copy size={17} />
        {label}
      </Button>
      {state === 'saved' && (
        <p className="hint" role="status">
          {success}
        </p>
      )}
      {state === 'manual' && !disabled && (
        <label>
          Copy the selected text manually
          <textarea readOnly ref={selection} value={text} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  )
}
// Opens the traveler's own WhatsApp or mail app with the draft filled in.
// Cutoff stores no contact and sends nothing, so the traveler still picks the
// recipient and presses send there.
export const whatsappHref = (text: string) => 'https://wa.me/?text=' + encodeURIComponent(text.trim())
export const mailHref = (text: string, subject: string) =>
  `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.trim())}`
export function ShareLinks({ text, subject }: { text: string; subject: string }) {
  if (!text.trim()) return null
  return (
    <div className="actions" role="group" aria-label="Open this draft in another app">
      <a className="btn secondary" href={whatsappHref(text)} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={17} />
        Open in WhatsApp
      </a>
      <a className="btn secondary" href={mailHref(text, subject)}>
        <Mail size={17} />
        Open in email
      </a>
    </div>
  )
}
export function Unavailable({
  privatePage = false,
  error,
  retry,
}: {
  privatePage?: boolean
  error?: unknown
  retry?: () => void
}) {
  const unavailable = error instanceof ApiError && error.status === 404
  const hosted = error instanceof ApiError && error.code === 'hosted'
  return (
    <Page narrow>
      <Title art="map" kicker="Cutoff" sub={error ? message(error) : 'This address doesn’t lead to a page.'}>
        {hosted
          ? 'Available in the local version'
          : unavailable
            ? 'Trip unavailable'
            : error
              ? 'Unable to load this page'
              : 'Page not found'}
      </Title>
      <div className="actions">
        {hosted && (
          <a className="btn primary" href={LOCAL_GUIDE} target="_blank" rel="noopener noreferrer">
            How to run it locally
          </a>
        )}
        {retry && !unavailable && !hosted && <Button onClick={retry}>Try again</Button>}
        <Link to={privatePage ? '/trips' : '/'} className="btn secondary">
          {privatePage ? 'My trips' : 'Home'}
        </Link>
        <Link className="btn text" to="/check">
          Start a temporary check <ArrowRight size={17} />
        </Link>
      </div>
    </Page>
  )
}
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: ReactNode
  error?: string
  children: ReactNode
}) {
  const id = useId()
  const description =
    [hint ? id + '-hint' : null, error ? id + '-error' : null].filter(Boolean).join(' ') || undefined
  const props = { id, 'aria-describedby': description, 'aria-invalid': error ? true : undefined }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isValidElement<typeof props>(children) ? cloneElement(children, props) : children}
      {hint && <small id={id + '-hint'}>{hint}</small>}
      {error && (
        <span id={id + '-error'} className="field-error">
          {error}
        </span>
      )}
    </div>
  )
}
export function TextField({
  label,
  hint,
  ...props
}: ComponentProps<'input'> & { label: string; hint?: ReactNode }) {
  return (
    <Field label={label} hint={hint}>
      <input {...props} />
    </Field>
  )
}
export function Choice({
  checked,
  onChange,
  children,
  disabled = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <label className="choice">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}
export function ZoneList() {
  return (
    <datalist id="zones">
      {Array.from(
        new Set([
          'Asia/Kolkata',
          'UTC',
          'Europe/London',
          'America/New_York',
          'Asia/Dubai',
          'Asia/Singapore',
          'Asia/Tokyo',
          ...Intl.supportedValuesOf('timeZone'),
        ]),
      ).map((z) => (
        <option key={z} value={z} />
      ))}
    </datalist>
  )
}
export function whenEmpty(t?: Moment | null): Wall {
  return { date: t?.date ?? '', time: '', zone: t?.zone ?? '' }
}
export function TimeFields({
  title,
  value,
  change,
  label = 'Time',
  showZone = true,
}: {
  title: string
  value: Wall
  change: (next: Wall) => void
  label?: string
  showZone?: boolean
}) {
  const options = choices(value)
  const filled = !!(value.date && value.time && value.zone)
  const put = (updates: Partial<Wall>) => change({ ...value, offset: undefined, ...updates })
  return (
    <fieldset className="times">
      <legend>{title}</legend>
      <div className={'fields ' + (showZone ? 'three' : '')}>
        <TextField
          label="Date"
          type="date"
          value={value.date}
          onChange={(e) => put({ date: e.target.value })}
        />
        <TextField
          label={label + ' · 24 h'}
          placeholder="HH:mm"
          value={value.time}
          onChange={(e) => put({ time: e.target.value })}
          onBlur={() => {
            const raw = value.time.trim()
            const time = clocks(raw).find((c) => c.raw === raw)
            if (time) {
              if (value.time !== time.time) put({ time: time.time })
              return
            }
            const digits = raw.match(/^(\d{1,2}):?(\d\d)$/)
            if (digits) put({ time: digits[1].padStart(2, '0') + ':' + digits[2] })
          }}
          maxLength={12}
        />
        {showZone && (
          <TextField
            label="Time zone"
            list="zones"
            value={value.zone}
            placeholder="Asia/Kolkata"
            autoComplete="off"
            onChange={(e) => put({ zone: e.target.value })}
          />
        )}
      </div>
      {options.length === 2 ? (
        <div>
          <p className="hint">This clock time occurs twice. Choose the matching offset.</p>
          <div className="actions">
            {options.map((o) => (
              <Button
                variant={value.offset === o.offset ? 'primary' : 'secondary'}
                key={o.offset}
                onClick={() => change({ ...value, offset: o.offset })}
              >
                UTC{o.offset} · {new Date(o.ms).toISOString().slice(11, 16)} UTC
              </Button>
            ))}
          </div>
        </div>
      ) : filled && options.length === 0 ? (
        <small className="field-error">
          Check the date, time and time zone. This time might not exist locally.
        </small>
      ) : options[0] ? (
        <small>
          {shortDate(value.date, true)} · {value.zone} · UTC{options[0].offset}
        </small>
      ) : null}
    </fieldset>
  )
}
export function handle(fn: () => unknown) {
  return (event: FormEvent) => {
    event.preventDefault()
    fn()
  }
}
export function useWrite(onSuccess: (r: Update) => void, onError?: (e: ApiError) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const locked = useRef(false)
  const nav = useNavigate()
  async function run(p: Pending, verify = false) {
    if (locked.current) return
    setBusy(true)
    locked.current = true
    setError(null)
    try {
      const r = await (verify ? reconcile(p) : commit(p))
      onSuccess(r)
    } catch (e) {
      const issue = e instanceof ApiError ? e : new ApiError(message(e))
      setError(issue)
      onError?.(issue)
      if (issue.status === 401) nav('/sign-in')
    } finally {
      setBusy(false)
      locked.current = false
    }
  }
  const unknown = error instanceof Uncertain ? error.pending : null
  return {
    busy: busy || !!unknown,
    run,
    error,
    notice: error ? (
      <Notice tone="error">
        {error.message}
        {unknown && (
          <div className="actions">
            <Button variant="secondary" onClick={() => run(unknown, true)}>
              Check status
            </Button>
            <Button variant="text" onClick={() => run(unknown)}>
              Retry same update
            </Button>
          </div>
        )}
      </Notice>
    ) : null,
  }
}
export const dateIn = (ms: number, zone: string) => shortDate(local(ms, zone).date, true)
