import { createContext, useContext, useEffect, useState } from 'react'
import type { Booking, Decision, Itinerary, Mode, Role, Trip } from '../../packages/domain/types'
import { decide, acknowledged, canCompose } from '../../packages/domain/decide'
import { local, MINUTE } from '../../packages/domain/time'
import type { Pending, Update } from './api'
export type View =
  | 'decisions'
  | 'bookings'
  | 'detail'
  | 'message'
  | 'compare'
  | 'edit'
  | 'new'
  | 'people'
  | 'history'
  | 'settings'
  | 'save'
  | 'setup'
  | 'review'
  | 'arrival'
export type Workspace = {
  plan: Itinerary
  mode: Mode
  role: Role
  t?: Trip
  now: number
  fresh: boolean
  trusted: boolean
  current: string | undefined
  goto: (view: View, id?: string, replace?: boolean) => void
  refresh?: () => Promise<Trip | undefined>
  updated?: (r: Update) => void
  applyLocal?: (plan: Itinerary) => void
  change?: (p: Pending, success?: (r: Update) => void) => void
  pending?: boolean
  waiting?: number
}
export const WorkspaceContext = createContext<Workspace | null>(null)
export const useSpace = () => useContext(WorkspaceContext)!
export function useClock(stamp: number, disabled = false) {
  const [tick, setTick] = useState(() => performance.now())
  useEffect(() => {
    if (disabled) return
    const timer = setInterval(() => setTick(performance.now()), 1000)
    const refresh = () => setTick(performance.now())
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [disabled, stamp])
  return tick
}
export const wallNow = (at: number, zone: string) => local(at, zone).time
export function status(d: Decision) {
  if (d.group === 'reported') return d.headline
  if (!d.obligation) return d.group === 'fits' ? 'Fits with estimate' : 'Needs checking'
  if (acknowledged(d)) return 'Acknowledged · still open'
  if (d.b.work.previous || d.b.work.accepted) return 'Review again'
  return d.b.work.holder ? 'Awaiting acknowledgment' : 'Unassigned'
}
export const bookingPath = (t: Trip, b: Booking) => '/trips/' + t.id + '/bookings/' + b.id
export function messageAllowed(t: Trip, role: Role, id: string, now: number) {
  const b = t.bookings.find((x) => x.id === id)
  return !!b && canCompose(decide(b, t.arrival, now), t.shared, role)
}
export const minuteDiff = (ms: number) => Math.floor(ms / MINUTE)
