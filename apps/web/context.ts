import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import { unknownTrip, type Itinerary, type Terms } from '../../packages/domain/types'
import type { Hint } from '../../packages/domain/evidence'
import type { Wall } from '../../packages/domain/time'

export type Piece = { text: string; hint?: Hint; via?: string }
export type Screen =
  | 'setup'
  | 'arrival'
  | 'review'
  | 'decisions'
  | 'bookings'
  | 'detail'
  | 'compare'
  | 'message'
  | 'save'
  | 'kept'
export type Draft = {
  plan: Itinerary
  input: string
  queue: Piece[]
  leftover: string[]
  voice: boolean
  fromSpeech: boolean
  intake?: { queue: Piece[]; leftover: string[]; snippets?: string[] }
  selected?: string
  suggestion?: Partial<Wall> & { place?: string; ambiguous?: boolean }
  manual?: boolean
  explanation?: string
  booking?: Terms
  transferUntil?: number
  savedId?: string
}
export const blank = (): Draft => ({
  plan: unknownTrip(),
  input: '',
  queue: [],
  leftover: [],
  voice: false,
  fromSpeech: false,
})
export type AppContext = {
  username: string | null
  account: (name: string | null) => void
  guest: Draft
  setGuest: Dispatch<SetStateAction<Draft>>
  invite: string
  setInvite: (secret: string) => void
  returnTo: string
  setReturn: (path: string) => void
  museOff: boolean
  setMuseOff: (off: boolean) => void
  say: (notice: string) => void
}
export const Context = createContext<AppContext | null>(null)
export const useApp = () => useContext(Context)!
export function localReturn(path: string) {
  return /^(?:\/check|\/join|\/account|\/trips(?:\/[a-zA-Z0-9-]+)*)$/.test(path) ? path : '/trips'
}
