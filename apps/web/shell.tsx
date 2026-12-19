import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useApp } from './context'
import { HOSTED, LOCAL_GUIDE } from './hosted'
import './story.css'

export function Start({ primary = false }: { primary?: boolean }) {
  const { guest } = useApp()
  const resume = guest.plan.bookings.length > 0
  return (
    <NavLink
      to="/check"
      className={primary ? 'story-primary' : ''}
      state={{ screen: resume ? 'decisions' : 'setup', focus: !resume }}
    >
      Check my trip
    </NavLink>
  )
}
export function SymbolIcon({ name }: { name: string }) {
  return (
    <span className="story-symbol" aria-hidden="true">
      {name}
    </span>
  )
}
export function SiteHeader() {
  const loc = useLocation()
  const home = loc.pathname === '/'
  const { username, setReturn } = useApp()
  const [menu, changeMenu] = useState<string | null>(null)
  const open = menu === loc.key
  const trigger = useRef<HTMLButtonElement>(null)
  const bar = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    bar.current?.querySelector<HTMLAnchorElement>('.site-links a')?.focus({ preventScroll: true })
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        changeMenu(null)
        trigger.current?.focus()
      }
    }
    function outside(e: Event) {
      if (e.target instanceof Node && !bar.current?.contains(e.target)) changeMenu(null)
    }
    window.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const account = username ? (home ? '/trips' : '/account') : '/sign-in'
  return (
    <header ref={bar} className={'story story-nav ' + (home ? 'is-home' : 'in-app')}>
      <div className="story-width">
        <Link
          className="story-id"
          aria-label="Cutoff home"
          to="/"
          onClick={() => {
            changeMenu(null)
            if (home) window.scrollTo(0, 0)
          }}
        >
          <img src="/mark.svg" width="32" height="32" alt="" />
          Cutoff
        </Link>
        <nav aria-label="Main">
          <div className="site-links" id="site-links" data-open={open} onClick={() => changeMenu(null)}>
            <Start />
            <NavLink to="/sample">Delhi example</NavLink>
            {username && !home && <NavLink to="/trips">Trips</NavLink>}
            <NavLink to="/help">Help</NavLink>
          </div>
          {HOSTED ? (
            <a className="story-login" href={LOCAL_GUIDE} target="_blank" rel="noopener noreferrer">
              Run locally
              <SymbolIcon name="north_east" />
            </a>
          ) : (
            <NavLink
              className="story-login"
              to={account}
              onClick={() => {
                changeMenu(null)
                if (!username) setReturn('/trips')
              }}
            >
              {username ? (home ? 'Trips' : 'Account') : 'Sign in'}
              <SymbolIcon name="north_east" />
            </NavLink>
          )}
          {!home && (
            <button
              className="nav-toggle"
              ref={trigger}
              type="button"
              aria-label={open ? 'Close navigation' : 'Open navigation'}
              aria-expanded={open}
              aria-controls="site-links"
              onClick={() => changeMenu(open ? null : loc.key)}
            >
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}
export function SiteFooter() {
  const home = useLocation().pathname === '/'
  return (
    <footer className="story story-foot">
      <div className="story-width">
        <div>
          <Link to="/">
            <strong>Cutoff</strong>
          </Link>
          <span>
            {home
              ? 'Fictional Delhi example (19 Dec, 16:48 IST)'
              : HOSTED
                ? 'Fictional examples only · Hosted demo, guest features only'
                : 'Fictional examples only · Local edition'}
          </span>
        </div>
        <nav aria-label="More">
          <Link to="/help">Help</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
      </div>
    </footer>
  )
}
