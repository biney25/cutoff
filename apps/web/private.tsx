import { JourneyScene, TravelArt } from './travel-art'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  ChevronRight,
  Clock3,
  CloudFog,
  FileText,
  History as HistoryIcon,
  KeyRound,
  Link2,
  LogOut,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { type Snapshot, type Summary, roleName } from '../../packages/domain/types'
import { steps } from '../../packages/domain/practice'
import { dateTime, local } from '../../packages/domain/time'
import { labels } from '../../packages/contracts/input'
import { blank, useApp } from './context'
import { ApiError, command, get, type Update } from './api'
import {
  Back,
  Button,
  Choice,
  Confirm,
  CopyButton,
  Loading,
  Notice,
  Page,
  TextField,
  Title,
  Unavailable,
  dateIn,
  useDirty,
  useWrite,
} from './ui'
import { WorkspaceContext, useClock, useSpace, wallNow, type Workspace, type View } from './workspace'
import { Decisions, MessageEditor } from './decisions'
import { BookingForm, BookingList } from './booking'
import { Compare } from './compare'

export function TripList() {
  const { username, setGuest } = useApp()
  const go = useNavigate()
  const q = useQuery({
    queryKey: ['trips', username],
    queryFn: ({ signal }) => get<{ items: Summary[] }>('/trips', { signal }),
  })
  const create = useWrite((r) => go('/trips/' + r.trip.id))
  if (q.isPending)
    return (
      <Page>
        <Loading label="Loading your trips" />
      </Page>
    )
  if (!q.data || q.error) return <Unavailable error={q.error} retry={() => q.refetch()} />
  const items = q.data.items
  const full = items.length >= 5
  const practice = items.find((x) => x.role === 'owner' && x.practice)
  return (
    <Page>
      <Title
        kicker={`Private · ${items.length} of 5 memberships`}
        sub="Your most recently updated trips come first."
        action={
          <Button
            onClick={() => {
              setGuest(blank())
              go('/trips/new')
            }}
            disabled={full}
          >
            <Plus size={18} />
            New trip
          </Button>
        }
      >
        Trips
      </Title>
      <div className="stack">
        {full && (
          <Notice tone="warn">
            You have five trips. Leave a shared trip or delete one you own before adding another.
          </Notice>
        )}
        {create.notice}
        {!items.length && (
          <div className="panel empty-trip stack">
            <TravelArt item="folio" />
            <h2>No trips saved yet</h2>
            <p>
              Check an arrival before deciding to save it. Your temporary check stays private to this tab.
            </p>
            <Link className="btn primary" to="/check">
              Start a check <ArrowRight size={16} />
            </Link>
          </div>
        )}
        <div className="trip-cards">
          {items.map((x) => (
            <Link className="panel trip-link" key={x.id} data-restore={x.id} to={'/trips/' + x.id}>
              <div className="spread">
                <div className="micro">
                  {x.practice ? 'Practice · simulated time' : 'Saved trip'} · {roleName(x.role)}
                </div>
                {x.shared && <UsersRound size={20} />}
              </div>
              <h2>{x.title}</h2>
              <p>Landing · {dateTime(x.arrival)}</p>
              <div className="trip-next">
                <span>
                  {x.next || 'Add a booking'} {x.cutoff && (x.inclusive ? 'by ' : 'before ') + x.cutoff.time}
                </span>
                <ChevronRight size={18} />
              </div>
              {x.next && (
                <small>
                  {x.holder ? roleName(x.holder, x.role) : 'No current holder'}
                  {x.review ? ' · Review needed' : ''}
                </small>
              )}
            </Link>
          ))}
        </div>
        <div className="practice-banner">
          <div>
            <span className="micro">
              <CloudFog size={16} /> Practice trip
            </span>
            <h2>Delhi in the fog</h2>
            <p>
              {practice
                ? 'Your saved example is ready to reopen.'
                : 'Start at the original 17:15 arrival. Try a delay, share with a companion and correct a deadline using simulated time.'}
            </p>
          </div>
          <JourneyScene kind="practice" />
          <Button
            variant="secondary"
            disabled={!practice && full}
            busy={create.busy && 'Opening…'}
            onClick={() =>
              practice ? go('/trips/' + practice.id) : create.run(command('/trips', { practice: true }))
            }
          >
            {practice ? 'Open practice trip' : 'Save a practice trip'} <ArrowRight size={16} />
          </Button>
        </div>
      </div>
    </Page>
  )
}

export function Join() {
  const { username, invite, setInvite, setReturn } = useApp()
  const [accept, agree] = useState(false)
  const go = useNavigate()
  const write = useWrite((r) => {
    setInvite('')
    go('/trips/' + r.trip.id, { replace: true })
  })
  const [trip, secret] = invite.split('.')
  const valid = /^[\w-]{36}\.[\w-]{43}$/.test(invite) && write.error?.status !== 410
  function decline() {
    setInvite('')
    setReturn('/trips')
    go(username ? '/trips' : '/', { replace: true })
  }
  return (
    <Page narrow>
      <Title
        art="paper"
        kicker="Private invitation"
        sub="This link doesn’t add you to a trip until you choose to join."
      >
        {valid ? 'Join as a companion' : 'Invite unavailable'}
      </Title>
      <section className="panel stack">
        {valid ? (
          <>
            <div className="icon-tile">
              <UsersRound />
            </div>
            <p>
              You’ll be able to read every current booking excerpt, including unresolved terms, and the latest
              80 changes. You can compare arrivals and accept deadlines assigned to you. Only the owner edits
              bookings.
            </p>
            <p>
              Links expire after 30 minutes and work once. Only join if you know and trust the sender.
              Reloading this page loses the link.
            </p>
            {write.notice}
            {username ? (
              <>
                <Choice checked={accept} onChange={agree}>
                  I understand what will be shared. Join as {username}.
                </Choice>
                <Button
                  busy={write.busy && 'Joining…'}
                  disabled={!accept}
                  onClick={() => write.run(command('/join', { trip, secret, consent: true }))}
                >
                  Join trip <ArrowRight size={16} />
                </Button>
              </>
            ) : (
              <Button
                onClick={() => {
                  setReturn('/join')
                  go('/sign-in')
                }}
              >
                <KeyRound size={16} />
                Sign in to continue
              </Button>
            )}
          </>
        ) : (
          <p>
            Reopen your original invitation. If it expired, was used or was revoked, ask the owner for a
            replacement.
          </p>
        )}
        <Button variant="text" onClick={decline}>
          {valid ? 'Decline' : username ? 'Go to trips' : 'Return home'}
        </Button>
      </section>
    </Page>
  )
}

function People() {
  const { role, t: trip, fresh, change, pending } = useSpace()
  const t = trip!,
    owner = role === 'owner'
  const [agree, check] = useState(false),
    [link, setLink] = useState(''),
    [confirm, ask] = useState<'remove' | 'revoke' | ''>('')
  const path = '/trips/' + t.id
  const hasLink = !!t.inviteUntil && t.inviteUntil > Date.now() && !t.shared
  const disabled = !fresh || pending
  const go = useNavigate()
  function create() {
    change?.(command(path + '/invite', { consent: true }, t.rev), (r) => {
      setLink(r.invite ? location.origin + '/join#' + t.id + '.' + r.invite : '')
      check(false)
    })
  }
  return (
    <div className="stack">
      <Title
        nested
        art="folio"
        kicker="Access"
        sub="One owner and one optional companion can share this trip."
      >
        People
      </Title>
      <section className="panel stack">
        <div className="person-row">
          <span className="icon-tile">
            <ShieldCheck size={20} />
          </span>
          <div>
            <h3>{roleName('owner', role)}</h3>
            <p>Edits bookings, changes arrivals and assigns deadlines.</p>
          </div>
        </div>
        <hr />
        <div className="person-row">
          <span className="icon-tile">
            <UsersRound size={20} />
          </span>
          <div>
            <h3>
              {t.shared
                ? roleName('companion', role)
                : hasLink
                  ? 'Invitation pending'
                  : 'Companion spot open'}
            </h3>
            <p>
              {t.shared
                ? 'Reads terms, compares arrivals and reports on assigned tasks.'
                : 'Only a signed-in person with your link can join.'}
            </p>
          </div>
        </div>
        {t.shared && (
          <Button disabled={disabled} variant="danger" onClick={() => ask('remove')}>
            <LogOut size={16} />
            {owner ? 'Remove companion' : 'Leave trip'}
          </Button>
        )}
      </section>
      {owner && !t.shared && (
        <section className="panel stack">
          <h2>Invite someone you trust</h2>
          <p>
            Your companion can see all saved excerpts, including unresolved terms, and up to 80 changes.
            Anyone who receives a forwarded link could join. Links expire after 30 minutes, work once and are
            never emailed automatically.
          </p>
          <Notice>
            This is a local trip. Open the link in another signed-in browser profile on this computer. It
            won’t reach another device.
          </Notice>
          {hasLink && (
            <>
              <p>
                <b>Pending</b> · Expires{' '}
                {new Date(t.inviteUntil!).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{' '}
                on your device clock.
              </p>
              {link ? (
                <CopyButton
                  label="Copy invite link"
                  success="Link copied. Share it privately with one trusted person."
                  text={link}
                  disabled={disabled}
                />
              ) : (
                <Notice>The link is shown only once. Replace it if you no longer have it.</Notice>
              )}
              <Button variant="danger" disabled={disabled} onClick={() => ask('revoke')}>
                Revoke link
              </Button>
            </>
          )}
          <Choice checked={agree} onChange={check}>
            I understand the full trip will be shared. {hasLink && 'A new link invalidates the previous one.'}
          </Choice>
          <Button disabled={disabled || !agree} busy={pending && 'Updating…'} onClick={create}>
            <Link2 size={17} />
            {hasLink ? 'Replace invite link' : 'Create invite link'}
          </Button>
        </section>
      )}
      {confirm && (
        <Confirm
          title={
            confirm === 'revoke'
              ? 'Revoke the pending link?'
              : owner
                ? 'Remove companion?'
                : 'Leave this trip?'
          }
          cancel={() => ask('')}
          accept={confirm === 'revoke' ? 'Revoke' : owner ? 'Remove' : 'Leave'}
          confirm={() => {
            if (confirm === 'revoke')
              change?.(command(path + '/invite', {}, t.rev, 'DELETE'), () => {
                setLink('')
                ask('')
              })
            else
              change?.(command(path + '/companion', { confirm: true }, t.rev, 'DELETE'), () => {
                ask('')
                if (!owner) go('/trips', { replace: true })
              })
          }}
        >
          <p>
            {confirm === 'revoke'
              ? 'This link will stop working immediately.'
              : 'The companion will lose access and their open responsibilities will be cleared. Earlier reports remain in history. Already copied information cannot be recalled.'}
          </p>
        </Confirm>
      )}
    </div>
  )
}

function HistoryPage({ eventId }: { eventId?: string }) {
  const { t: trip, role, goto } = useSpace()
  const t = trip!
  const base = '/trips/' + t.id
  if (eventId) {
    const e = t.events.find((x) => x.id === eventId)
    return (
      <div className="stack">
        <Back to={base + '/history'}>All changes</Back>
        {e ? (
          <section className="panel stack">
            <div className="micro">History · read only · v{e.rev}</div>
            <h2>{e.event}</h2>
            <p>
              {roleName(e.by, role)} · {new Date(e.at).toLocaleString('en-GB')} device time
            </p>
            {e.practiceAt && <p>Simulated time · {wallNow(e.practiceAt, 'Asia/Kolkata')} IST</p>}
            {e.from && (
              <div>
                <b>Before</b>
                <p>{e.from}</p>
              </div>
            )}
            {e.to && (
              <div>
                <b>After</b>
                <p>{e.to}</p>
              </div>
            )}
            {e.invalidated && (
              <Notice tone="warn">
                Earlier acceptance superseded · {dateTime(local(e.invalidated, t.arrival.zone))}
              </Notice>
            )}
            <small>Committed operation · {e.ref}</small>
            <Button onClick={() => goto('decisions')}>Return to current trip</Button>
          </section>
        ) : (
          <Notice>Change unavailable. Only the latest 80 changes are retained.</Notice>
        )}
      </div>
    )
  }
  return (
    <div className="stack">
      <Title
        nested
        kicker="Read only"
        sub="Latest 80 changes. Practice times are simulated. Recorded times use your device’s time zone."
      >
        History
      </Title>
      <div className="history-list">
        {t.events.map((e) => (
          <Link className="history-row" key={e.id} data-restore={e.id} to={base + '/history/' + e.id}>
            <span className="version">v{e.rev}</span>
            <div>
              <h3>{e.event}</h3>
              {(e.from || e.to) && (
                <div className="change-values">
                  {e.from && <span>{e.from}</span>}
                  {e.from && e.to && <ArrowRight size={15} />}
                  {e.to && <b>{e.to}</b>}
                </div>
              )}
              <p>
                {roleName(e.by, role)} ·{' '}
                {e.practiceAt ? 'Practice ' + wallNow(e.practiceAt, 'Asia/Kolkata') + ' · ' : ''}
                {new Date(e.at).toLocaleString('en-GB')}
                {e.event === 'Traveler report' && <span className="report-reference"> · Ref {e.ref}</span>}
              </p>
            </div>
            <ChevronRight size={17} />
          </Link>
        ))}
      </div>
      <Button variant="text" onClick={() => goto('decisions')}>
        Return to current trip
      </Button>
    </div>
  )
}
function SettingsPage() {
  const { t: trip, change, pending, fresh, goto } = useSpace()
  const t = trip!
  const [original, setOriginal] = useState(t)
  const [fields, set] = useState({ title: t.title, place: t.place, cause: t.cause })
  const [confirm, type] = useState('')
  const [error, fail] = useState('')
  const changed =
    fields.title !== original.title || fields.place !== original.place || fields.cause !== original.cause
  const dirty = useDirty(changed || !!confirm)
  const go = useNavigate()
  const stale = original.rev !== t.rev
  const disabled = !!pending || !fresh || stale
  return (
    <div className="stack">
      <Title nested art="folio" kicker="Owner controls">
        Trip settings
      </Title>
      {stale && (
        <Notice tone="warn">
          Latest trip · {t.title}, {t.place}, {t.cause || 'no cause'}.{' '}
          <Button
            variant="text"
            onClick={() => {
              setOriginal(t)
              type('')
            }}
          >
            Review my edits against this version
          </Button>
        </Notice>
      )}
      <div className="panel stack">
        {error && <Notice tone="error">{error}</Notice>}
        {(['title', 'place', 'cause'] as const).map((key) => (
          <TextField
            key={key}
            label={{ title: 'Title', place: 'Arrival city', cause: 'Cause · optional' }[key]}
            maxLength={60}
            value={fields[key]}
            onChange={(e) => set({ ...fields, [key]: e.target.value })}
          />
        ))}
        <small>The arrival city is a label. Compare arrivals to change the time or zone.</small>
        <div className="actions">
          <Button
            disabled={disabled || !changed}
            onClick={() => {
              if (!labels.safeParse(fields).success) {
                fail('Check your title, place and cause. Remove personal details.')
                return
              }
              change?.(command('/trips/' + t.id, fields, original.rev, 'PATCH'), () => {
                dirty.allow()
                goto('decisions')
              })
            }}
          >
            Save details
          </Button>
          <Button variant="text" onClick={() => goto('compare')}>
            Compare arrivals
          </Button>
        </div>
      </div>
      <div className="panel stack">
        <h2>Delete this trip</h2>
        <p>Both members lose access to all bookings and history. This can’t be undone.</p>
        <TextField
          label={`Type “${t.title}” to confirm`}
          autoComplete="off"
          value={confirm}
          onChange={(e) => type(e.target.value)}
        />
        <Button
          disabled={disabled || confirm !== t.title}
          variant="danger"
          onClick={() =>
            change?.(command('/trips/' + t.id, { confirm }, t.rev, 'DELETE'), () => {
              dirty.allow()
              go('/trips', { replace: true })
            })
          }
        >
          <Trash2 size={17} />
          Delete trip permanently
        </Button>
      </div>
      {dirty.dialog}
    </div>
  )
}

const tabs = [
  ['decisions', 'Decisions', Clock3],
  ['bookings', 'Bookings', FileText],
  ['people', 'People', UsersRound],
  ['history', 'History', HistoryIcon],
] as const
function PrivateHeader({ active }: { active: View }) {
  const { t: trip, role, change, fresh, pending, refresh } = useSpace()
  const t = trip!,
    base = '/trips/' + t.id
  const next = t.practice === null ? null : steps[t.practice + 1]
  return (
    <>
      <div className="spread top-row">
        <Back to="/trips">Trips</Back>
        <div className="actions">
          <Button variant="text" onClick={() => refresh?.()}>
            <RotateCcw size={16} />
            Refresh
          </Button>
          {role === 'owner' && (
            <Link className="btn icon" aria-label="Trip settings" to={base + '/settings'}>
              <Settings size={19} />
            </Link>
          )}
        </div>
      </div>
      {t.practice !== null && (
        <div className="mode-strip">
          <span>
            <Clock3 size={16} />
            Practice trip · simulated time
          </span>
          <b>19 Dec 2026 · {steps[t.practice].time} IST</b>
          {role === 'owner' && next && (
            <Button
              variant="secondary"
              className="sm"
              disabled={!fresh || pending}
              onClick={() => change?.(command(base + '/practice-step', { next: next.time }, t.rev))}
            >
              Advance to {next.time} <ArrowRight size={14} />
            </Button>
          )}
        </div>
      )}
      <div className="trip-heading">
        <div>
          <h1 tabIndex={-1}>{t.title}</h1>
          <p>
            {roleName(role)} · {t.shared ? 'Shared' : 'Private'} · v{t.rev} · Expires{' '}
            {dateIn(t.expires, t.arrival.zone)}
          </p>
        </div>
      </div>
      <nav className="tabs" aria-label="Trip">
        {tabs.map(([key, label, Icon]) => (
          <NavLink
            key={key}
            end={key === 'decisions'}
            to={key === 'decisions' ? base : base + '/' + key}
            className={key === active ? 'current' : ''}
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}

type Observed = Snapshot & { readAt: number; localAt: number }
const observe = (s: Snapshot): Observed => ({ ...s, readAt: performance.now(), localAt: Date.now() })
export function PrivateTrip() {
  const { tripId = '', '*': route = '' } = useParams()
  const [part, id, action] = route.split('/')
  const section: View = (
    !part
      ? 'decisions'
      : part === 'bookings'
        ? id === 'new'
          ? 'new'
          : action === 'edit'
            ? 'edit'
            : action === 'message'
              ? 'message'
              : id
                ? 'detail'
                : 'bookings'
        : part
  ) as View
  const isHistory = section === 'history'
  const { username, account, setReturn } = useApp()
  const go = useNavigate(),
    loc = useLocation()
  const base = '/trips/' + tripId
  const key = ['trip', username, tripId, isHistory ? 'history' : 'current']
  const cache = useQueryClient()
  const [active, setActive] = useState(!document.hidden)
  const [connected, setConnected] = useState(navigator.onLine)
  const [needsCheck, setNeed] = useState(false)
  const [status, setStatus] = useState('')
  const [entered, setEntered] = useState(loc.key)
  const [interval] = useState(() => 14500 + Math.floor(Math.random() * 1000))
  const manualRead = useRef(false)
  const last = useRef<number | null>(null)
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal, queryKey }) => {
      const current = cache.getQueryData<Observed>(queryKey)
      const poll = !!current && !manualRead.current
      manualRead.current = false
      const s = await get<Snapshot & { unchanged?: boolean }>(base + (isHistory ? '/history' : ''), {
        signal,
        known: !isHistory ? current?.trip.rev : undefined,
        poll,
      })
      if (s.unchanged && current) return observe({ ...current, now: s.now })
      return observe(s)
    },
    refetchInterval: active && connected ? interval : false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    structuralSharing: false,
  })
  const snapshot = query.data
  const tick = useClock(snapshot?.readAt ?? 0)
  const age = snapshot ? Math.max(0, tick - snapshot.readAt, Date.now() - snapshot.localAt) : 0
  const error = query.error
  const failed =
    error instanceof ApiError ? [401, 403, 404].includes(error.status) || error.code === 'version' : false
  const refetch = query.refetch
  const revalidate = useCallback(async () => {
    if (!navigator.onLine) {
      setConnected(false)
      return
    }
    setNeed(true)
    manualRead.current = true
    const result = await refetch({ cancelRefetch: false })
    setNeed(false)
    return !result.error ? result.data?.trip : undefined
  }, [refetch])
  useEffect(() => {
    if (loc.key === entered) return
    let live = true
    void revalidate().finally(() => {
      if (live) setEntered(loc.key)
    })
    return () => {
      live = false
    }
  }, [loc.key, entered, revalidate])
  useEffect(() => {
    function focus() {
      setActive(!document.hidden)
      if (!document.hidden) {
        setConnected(navigator.onLine)
        void revalidate()
      }
    }
    const lost = () => {
      setConnected(false)
      setNeed(true)
    }
    window.addEventListener('online', focus)
    window.addEventListener('offline', lost)
    window.addEventListener('focus', focus)
    document.addEventListener('visibilitychange', focus)
    return () => {
      window.removeEventListener('online', focus)
      window.removeEventListener('offline', lost)
      window.removeEventListener('focus', focus)
      document.removeEventListener('visibilitychange', focus)
    }
  }, [revalidate])
  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) {
      account(null)
      setReturn(loc.pathname)
      go('/sign-in', { replace: true })
      return
    }
    if (failed) cache.removeQueries({ queryKey: ['policy', tripId] })
  }, [failed, error, account, cache, tripId, setReturn, go, loc.pathname])
  useEffect(() => {
    if (!snapshot) return
    const revision = snapshot.trip.rev
    if (last.current !== null && last.current < revision)
      setStatus(snapshot.trip.events[0]?.event + ' · v' + revision)
    last.current = revision
  }, [snapshot])
  const then = useRef<((r: Update) => void) | undefined>(undefined)
  const write = useWrite(
    (r) => {
      if (r.trip) {
        last.current = r.trip.rev
        cache.setQueryData(['trip', username, tripId, 'current'], observe(r))
        if (isHistory) void query.refetch()
      }
      setStatus(
        r.disposition === 'unchanged'
          ? 'No changes.'
          : (r.replayed ? 'Verified saved update' : 'Saved') +
              ' · v' +
              r.appliedRev +
              ' · ' +
              r.op.slice(0, 8),
      )
      then.current?.(r)
    },
    (err) => {
      if ([403, 404, 409].includes(err.status)) void revalidate()
    },
  )
  if (query.isPending || entered !== loc.key)
    return (
      <Page>
        <Loading />
      </Page>
    )
  if (failed || !snapshot || age > 300000 || snapshot.trip.expires <= snapshot.now + age)
    return (
      <Unavailable
        privatePage
        error={query.error ?? new Error('Refresh to verify access before showing this trip.')}
        retry={revalidate}
      />
    )
  const t = snapshot.trip
  const fresh = !error && age < 30000 && connected && !needsCheck
  const now =
    t.practice === null
      ? snapshot.now + (fresh ? Math.floor(Math.max(0, tick - snapshot.readAt)) : 0)
      : steps[t.practice].ms
  const current = part === 'bookings' && id !== 'new' ? id : undefined
  const goto: Workspace['goto'] = (view, bid, replace = false) => {
    const path =
      view === 'decisions'
        ? ''
        : view === 'new'
          ? '/bookings/new'
          : view === 'message' || view === 'detail' || view === 'edit'
            ? '/bookings/' + bid + (view === 'detail' ? '' : '/' + view)
            : '/' + view
    go(base + path, { replace })
  }
  const change: Workspace['change'] = (p, cb) => {
    if (!fresh || write.busy) return
    then.current = cb
    void cache.cancelQueries({ queryKey: key })
    void write.run(p)
  }
  const w: Workspace = {
    t,
    mode: t.practice === null ? 'saved' : 'practice',
    plan: t,
    role: snapshot.role,
    current,
    now,
    fresh,
    trusted: fresh,
    refresh: revalidate,
    goto,
    change,
    pending: write.busy,
  }
  const activeTab = ['detail', 'edit', 'new', 'message'].includes(section)
    ? 'bookings'
    : section === 'compare'
      ? 'decisions'
      : section
  const form = ['new', 'edit', 'people', 'history', 'settings', 'bookings'].includes(section)
  const owner = snapshot.role === 'owner'
  const valid =
    (current === undefined || t.bookings.some((b) => b.id === current)) &&
    (!action || (part === 'bookings' && ['edit', 'message'].includes(action))) &&
    (owner || !['edit', 'new', 'settings'].includes(section))
  return (
    <WorkspaceContext.Provider value={w}>
      <Page className="private-page">
        <PrivateHeader active={activeTab} />
        <div className={'stack ' + (form ? 'form-stack' : '')}>
          {!fresh && (
            <Notice tone="warn">
              Last checked at {new Date(snapshot.now).toLocaleTimeString('en-GB')} · refresh before acting.
              Times are frozen.{' '}
              <Button variant="text" onClick={revalidate}>
                Refresh now
              </Button>
            </Notice>
          )}
          {fresh && (
            <div className="fresh-line">
              <span className="live-dot" />
              Checked at{' '}
              {new Date(snapshot.now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} ·
              device zone{status && <span role="status">{status}</span>}
            </div>
          )}
          {write.notice}
          {!valid ? (
            <Notice>
              Booking or page unavailable. <Back to={base}>Return to trip</Back>
            </Notice>
          ) : section === 'decisions' || section === 'detail' ? (
            <Decisions detail={section === 'detail'} />
          ) : section === 'bookings' ? (
            <BookingList />
          ) : section === 'new' || section === 'edit' ? (
            <BookingForm key={loc.key} />
          ) : section === 'message' ? (
            <MessageEditor key={loc.key} />
          ) : section === 'people' ? (
            <People />
          ) : section === 'history' ? (
            <HistoryPage eventId={id} />
          ) : section === 'settings' ? (
            <SettingsPage />
          ) : section === 'compare' ? (
            <Compare />
          ) : (
            <Unavailable privatePage />
          )}
        </div>
      </Page>
    </WorkspaceContext.Provider>
  )
}
