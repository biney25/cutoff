import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import {
  createBrowserRouter,
  Link,
  NavLink,
  RouterProvider,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom'
import { ArrowUpRight, Menu, X, UserRound } from 'lucide-react'
import { Context, blank, localReturn, useApp } from './context'
import { session, ApiError } from './api'
import { Home } from './home'
import { InfoPage } from './info'
import { Button, Loading, Mark, Unavailable, ZoneList } from './ui'
import { Check, Example } from './guest'
import './styles.css'

const privateViews = () => import('./private')
const PrivateTrip = lazy(() => privateViews().then((m) => ({ default: m.PrivateTrip })))
const TripList = lazy(() => privateViews().then((m) => ({ default: m.TripList })))
const Join = lazy(() => privateViews().then((m) => ({ default: m.Join })))
const Account = lazy(() => import('./auth').then((m) => ({ default: m.Account })))
const Auth = lazy(() => import('./auth').then((m) => ({ default: m.Auth })))

// An invitation secret must never survive a redirect, a refresh or a new tab.
let incoming = location.pathname === '/join' ? location.hash.slice(1) : ''
if (location.hash && location.pathname === '/join') history.replaceState(null, '', '/join')
if (['/check', '/trips/new'].includes(location.pathname)) {
  const reloaded =
    (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type === 'reload'
  history.replaceState({ usr: { screen: 'setup', reloaded } }, '', location.pathname)
}
const cache = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (n, e) =>
        n < 2 && (!(e instanceof ApiError) || !e.status || e.status >= 500 || e.status === 429),
      retryDelay: (n, e) =>
        e instanceof ApiError && e.retryAfter ? e.retryAfter * 1000 : 400 * 2 ** n + Math.random() * 250,
      refetchOnWindowFocus: true,
      staleTime: 0,
      gcTime: 0,
      networkMode: 'always',
    },
  },
})
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cutoff-session') : undefined
function readPreference() {
  try {
    return localStorage.getItem('cutoff-no-muse') === '1'
  } catch {
    return false
  }
}

function Guard({ children }: { children: ReactNode }) {
  const { username, setReturn } = useApp()
  const loc = useLocation()
  const go = useNavigate()
  const identity = useQuery({
    queryKey: ['session'],
    queryFn: session,
    retry: false,
    refetchOnWindowFocus: true,
  })
  useEffect(() => {
    if (!identity.data) return
    if (!identity.data.username && window.location.pathname === loc.pathname) {
      setReturn(localReturn(loc.pathname))
      go('/sign-in', { replace: true, state: { expired: true } })
    }
  }, [identity.data, go, loc.pathname, setReturn])
  if (identity.isError && !username)
    return <Unavailable error={identity.error} retry={() => identity.refetch()} />
  if (!username || !identity.data?.username || identity.data.username !== username)
    return <Loading label="Checking sign-in" />
  return <>{children}</>
}
function Navigation() {
  const { username, setReturn, guest } = useApp()
  const { pathname } = useLocation()
  const [open, toggle] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = guest.plan.bookings.length ? 'My check' : 'Check'
  useEffect(() => {
    toggle(false)
  }, [pathname])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        toggle(false)
        trigger.current?.focus()
      }
    }
    if (open) window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [open])
  return (
    <header className="mast">
      <div className="wrap header-in">
        <Mark />
        <nav className={open ? 'nav open' : 'nav'} id="nav" aria-label="Main">
          <NavLink
            to="/check"
            state={{ screen: guest.plan.bookings.length ? 'decisions' : 'setup' }}
            onClick={() => toggle(false)}
          >
            {label}
          </NavLink>
          <NavLink to="/sample" onClick={() => toggle(false)}>
            Try the example
          </NavLink>
          {username && (
            <NavLink to="/trips" onClick={() => toggle(false)}>
              Trips
            </NavLink>
          )}
          <NavLink to="/help" onClick={() => toggle(false)}>
            Help
          </NavLink>
        </nav>
        <div className="header-actions">
          {username ? (
            <NavLink className="btn secondary account-link" to="/account">
              <UserRound size={17} />
              Account
            </NavLink>
          ) : (
            <NavLink className="btn secondary account-link" to="/sign-in" onClick={() => setReturn('/trips')}>
              Sign in <ArrowUpRight size={16} />
            </NavLink>
          )}
          <button
            className="btn icon menu"
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            ref={trigger}
            aria-expanded={open}
            aria-controls="nav"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}
function App() {
  const location = useLocation()
  const navType = useNavigationType()
  const path = location.pathname
  const [guest, setGuest] = useState(blank)
  const [invite, setInvite] = useState(() => {
    const s = incoming
    incoming = ''
    return s
  })
  const [returnTo, setReturn] = useState('/trips')
  const [museOff, setOff] = useState(readPreference)
  const [notice, say] = useState('')
  const [who, setWho] = useState<string | null>(null)
  const sessionInfo = useQuery({
    queryKey: ['session'],
    queryFn: session,
    enabled: path !== '/sample',
    retry: false,
    staleTime: 20000,
  })
  const clear = useCallback(() => {
    cache.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
    setWho(null)
    setGuest(blank())
    setInvite('')
    setReturn('/trips')
  }, [])
  useEffect(() => {
    const result = sessionInfo.data
    if (result && result.username !== who) {
      if (who) clear()
      setWho(result.username)
    }
  }, [sessionInfo.data, who, clear])
  const account = useCallback(
    (name: string | null) => {
      if (!name) clear()
      cache.setQueryData(['session'], (s: object | undefined) => ({ ...s, username: name }))
      setWho(name)
      channel?.postMessage(name ? 'in' : 'out')
    },
    [clear],
  )
  useEffect(() => {
    function refresh() {
      clear()
      cache.setQueryData(['session'], { username: null })
      void cache.invalidateQueries({ queryKey: ['session'] })
    }
    channel?.addEventListener('message', refresh)
    return () => channel?.removeEventListener('message', refresh)
  }, [clear])
  useEffect(() => {
    if (!guest.transferUntil) return
    const timer = setTimeout(() => setGuest(blank()), Math.max(0, guest.transferUntil - Date.now()))
    return () => clearTimeout(timer)
  }, [guest.transferUntil])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => say(''), 6000)
    return () => clearTimeout(t)
  }, [notice])
  const positions = useRef(new Map<string, { y: number; focus: string }>())
  useEffect(() => {
    const cur = location.key
    const savedPositions = positions.current
    const previous = savedPositions.get(cur)
    let lastFocus = ''
    function focus(e: FocusEvent) {
      const el = e.target
      if (el instanceof HTMLElement && el.dataset.restore) lastFocus = el.dataset.restore
    }
    const reset = () => {
      const heading = document.querySelector<HTMLElement>('main h1')
      if (!heading) return false
      document.title = (heading?.innerText.replace(/\n/g, ' ') || 'Travel deadline check') + ' · Cutoff'
      if (navType === 'POP' && previous) {
        window.scrollTo(0, previous.y)
        const el = document.querySelector<HTMLElement>('[data-restore="' + CSS.escape(previous.focus) + '"]')
        if (el) {
          el.focus({ preventScroll: true })
          return true
        }
      } else window.scrollTo(0, 0)
      if (!location.state?.focus && !document.querySelector('dialog[open]'))
        heading?.focus({ preventScroll: true })
      return true
    }
    const watch = new MutationObserver(() => {
      if (reset()) watch.disconnect()
    })
    const frame = requestAnimationFrame(() => {
      if (!reset()) watch.observe(document.querySelector('main')!, { subtree: true, childList: true })
    })
    document.addEventListener('focusin', focus)
    return () => {
      savedPositions.set(cur, { y: window.scrollY, focus: lastFocus })
      if (savedPositions.size > 40) savedPositions.delete(savedPositions.keys().next().value!)
      document.removeEventListener('focusin', focus)
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [location.key, location.state, navType])
  function setMuseOff(off: boolean) {
    setOff(off)
    try {
      if (off) localStorage.setItem('cutoff-no-muse', '1')
      else localStorage.removeItem('cutoff-no-muse')
    } catch {
      /* In-memory preference still applies. */
    }
  }
  return (
    <Context.Provider
      value={{
        username: who,
        account,
        guest,
        setGuest,
        invite,
        setInvite,
        returnTo,
        setReturn,
        museOff,
        setMuseOff,
        say,
      }}
    >
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Navigation />
      {notice && (
        <div className="toast" role="status">
          {notice}
          <Button aria-label="Dismiss" variant="icon" onClick={() => say('')}>
            <X size={17} />
          </Button>
        </div>
      )}
      <main id="main">
        <Suspense fallback={<Loading label="Opening page" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/sample" element={<Example />} />
            <Route path="/check" element={<Check />} />
            <Route path="/help" element={<InfoPage />} />
            <Route path="/privacy" element={<InfoPage policy />} />
            {['/sign-in', '/create-account', '/recover'].map((p) => (
              <Route key={p} path={p} element={<Auth key={p} />} />
            ))}
            <Route
              path="/account"
              element={
                <Guard>
                  <Account />
                </Guard>
              }
            />
            <Route
              path="/trips"
              element={
                <Guard>
                  <TripList />
                </Guard>
              }
            />
            <Route
              path="/trips/new"
              element={
                <Guard>
                  <Check />
                </Guard>
              }
            />
            <Route
              path="/trips/:tripId/*"
              element={
                <Guard>
                  <PrivateTrip key={path.split('/')[2]} />
                </Guard>
              }
            />
            <Route path="/join" element={<Join />} />
            <Route path="*" element={<Unavailable />} />
          </Routes>
        </Suspense>
      </main>
      <footer className="footer">
        <div className="wrap">
          <Mark />
          <span>Fictional examples only · Local edition</span>
          <nav aria-label="More">
            <Link to="/help">Help</Link>
            <Link to="/privacy">Privacy</Link>
          </nav>
        </div>
      </footer>
      <ZoneList />
    </Context.Provider>
  )
}
const router = createBrowserRouter([
  {
    path: '*',
    element: <App />,
    errorElement: (
      <div className="wrap page">
        <h1>We couldn’t display this page</h1>
        <p>Reload to recover. Unsaved changes may be lost.</p>
        <a href="/">Return home</a>
      </div>
    ),
  },
])
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={cache}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
)
