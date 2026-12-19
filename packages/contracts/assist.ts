import { z } from 'zod'
import { excerpt } from './input'
import type { Hint } from '../domain/evidence'
import type { Wall } from '../domain/time'
export const draftInput = z
  .strictObject({
    turn: z.uuid(),
    task: z.enum(['setup', 'estimate', 'review', 'contrast', 'shorten']),
    note: excerpt,
    excerpts: z.array(excerpt.refine((v) => v.length > 0)).max(3),
  })
  .refine(
    (v) => (v.task === 'contrast' ? v.excerpts.length === 2 : !!v.note || v.excerpts.length > 0),
    'Add an arrival or a short excerpt.',
  )
export type DraftInput = z.output<typeof draftInput>
export type Candidate = { ref: number; start: number; end: number; hint: Hint }
export type Proposal = {
  turn: string
  model: string
  elapsed: number
  arrival: Partial<Wall> & { place?: string; ambiguous?: boolean }
  candidates: Candidate[]
  differences?: { first: string; second: string; field: 'time' | 'condition' | 'trigger' | 'unclear' }
  clarify: 'date' | 'zone' | 'pickup' | 'minutes' | 'time' | 'terms' | 'which' | 'none'
  variant?: 'short' | 'original'
}
export type Speech = { text: string; model: string; elapsed: number }
// The providers tell the interface whose service receives the traveler's text or audio.
export type Provider = 'meta' | 'bedrock'
export type Capabilities = {
  text: boolean
  voice: boolean
  contrast: boolean
  textProvider: Provider | null
  voiceProvider: 'meta' | null
}
export const noAssist: Capabilities = {
  text: false,
  voice: false,
  contrast: false,
  textProvider: null,
  voiceProvider: null,
}
