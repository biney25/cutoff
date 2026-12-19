import { VERSION, type Snapshot } from '../../packages/domain/types'
import type { Capabilities, DraftInput, Proposal, Speech } from '../../packages/contracts/assist'
import { HOSTED, HOSTED_MESSAGE } from './hosted'

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = 'network',
    public ref = '',
    public field = '',
    public retryAfter?: number,
  ) {
    super(message)
  }
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Something went wrong. Please try again.'
type Session = { username: string | null; csrf: string; now: number }
let guard = ''
let checking: Promise<Session> | undefined
type Opt = {
  method?: string
  body?: unknown
  rev?: number
  op?: string
  poll?: boolean
  signal?: AbortSignal
  assist?: boolean
  known?: number
}
async function request<T>(path: string, opts: Opt = {}): Promise<T> {
  // The static hosted demo has no API. Fail clearly instead of fetching the page shell.
  if (HOSTED) throw new ApiError(HOSTED_MESSAGE, 0, 'hosted')
  const { method = 'GET', body, rev, op, signal, assist } = opts
  if (method !== 'GET' && !guard) await session()
  const headers = new Headers()
  if (method !== 'GET') {
    headers.set('Content-Type', body instanceof Blob ? 'audio/wav' : 'application/json')
    headers.set('X-Cutoff-CSRF', guard)
    headers.set('X-Cutoff-Version', VERSION)
  }
  if (rev !== undefined) headers.set('If-Match', String(rev))
  if (op) headers.set('Idempotency-Key', op)
  if (opts.poll) headers.set('X-Cutoff-Poll', '1')
  if (opts.known) headers.set('If-None-Match', String(opts.known))
  const timeout = AbortSignal.timeout(assist ? 8000 : 7200)
  try {
    const res = await fetch('/v1' + path, {
      method,
      body: body instanceof Blob ? body : JSON.stringify(body),
      headers,
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    })
    const value = await res.json()
    if (!res.ok) {
      if (value.code === 'csrf') guard = ''
      throw new ApiError(value.message, res.status, value.code, value.ref, value.field, value.retryAfter)
    }
    if (value.version && value.version !== VERSION)
      throw new ApiError('Reload for the latest calculation rules.', 409, 'version')
    return value as T
  } catch (e) {
    if (e instanceof ApiError) throw e
    if (signal?.aborted) throw new ApiError('Cancelled.', 0, 'cancel')
    throw new ApiError(
      timeout.aborted
        ? 'This took too long. You can try again.'
        : 'Connection lost. Check your network and try again.',
    )
  }
}
export function session() {
  checking ??= request<Session>('/session')
    .then((r) => {
      guard = r.csrf
      return r
    })
    .finally(() => {
      checking = undefined
    })
  return checking
}
export const get = <T>(path: string, opts?: Opt) => request<T>(path, opts)
export const authCall = (path: string, body: object, method = 'POST') =>
  request<{ username: string; key?: string }>(path, { method, body })
export const capabilities = (signal?: AbortSignal) => get<Capabilities>('/assist', { signal })
export const muse = (input: DraftInput, signal: AbortSignal) =>
  request<Proposal>('/assist/draft', { body: input, method: 'POST', assist: true, signal })
export const voice = (clip: Blob, signal: AbortSignal) =>
  request<Speech>('/assist/transcribe', { body: clip, method: 'POST', assist: true, signal })
export type Update = Snapshot & {
  op: string
  appliedRev: number
  disposition: 'applied' | 'deleted' | 'left' | 'unchanged'
  invite?: string
  replayed?: boolean
}
export type Pending = { path: string; method: string; body: object; rev?: number; op: string }
export const command = (path: string, body: object, rev?: number, method = 'POST'): Pending => ({
  path,
  method,
  body,
  rev,
  op: crypto.randomUUID(),
})
type Receipt = Pick<Update, 'op' | 'appliedRev' | 'disposition'> & { tripId?: string }
export class Uncertain extends ApiError {
  constructor(public pending: Pending) {
    super('We couldn’t confirm this update. Check its status before trying again.', 0, 'unknown')
  }
}
export async function reconcile(p: Pending): Promise<Update> {
  try {
    const r = await get<Receipt>('/operations/' + p.op)
    if (r.disposition === 'deleted' || r.disposition === 'left') return { ...r, replayed: true } as Update
    if (r.tripId) return { ...(await get<Snapshot>('/trips/' + r.tripId)), ...r, replayed: true }
  } catch (e) {
    if (e instanceof ApiError && [401, 404].includes(e.status)) throw e
  }
  throw new Uncertain(p)
}
export async function commit(p: Pending) {
  try {
    return await request<Update>(p.path, p)
  } catch (e) {
    if (e instanceof ApiError && e.status > 0 && e.status < 500) throw e
    return reconcile(p)
  }
}
