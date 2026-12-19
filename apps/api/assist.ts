import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import type { Router } from 'express'
import { AssistError, validateAudio } from '../assist/provider'
import { type Capabilities, draftInput, noAssist } from '../../packages/contracts/assist'
import { DAY } from '../../packages/domain/time'
import { current, guardId, source, quota } from './identity'
import { transaction, type Db } from './db'
import { Problem, slow } from './errors'

const issues = {
  unavailable: 'Assistance is unavailable. Continue by typing or enter the times yourself.',
  timeout: 'Assistance took too long. Your draft is intact. Check the times manually.',
  busy: 'Assistance is busy. You can keep working in the form.',
  rejected: 'The model provider couldn’t process this request. Review the text or enter details yourself.',
  invalid: 'We couldn’t verify this suggestion. Check the original words.',
  quiet: 'We couldn’t hear speech. Try a quieter place or type instead.',
  unsupported: 'Use a short microphone recording, up to 20 seconds.',
  private: 'The transcript may include identifying details. Enter a redacted version instead.',
}
type Issue = keyof typeof issues
function failure(code: Issue) {
  return new Problem(
    ['quiet', 'unsupported', 'private', 'invalid'].includes(code) ? 422 : 503,
    code,
    issues[code],
  )
}
export function assistance(api: Router, db: Db, clock: () => number, enabled: boolean) {
  let capabilities: Capabilities = noAssist
  type Job = { resolve: (r: unknown) => void; reject: (error: unknown) => void; timer: NodeJS.Timeout }
  const jobs = new Map<string, Job>()
  // Use a separate process so the model adapter receives no database config, session
  // cookies, membership keys or arbitrary URLs from its parent.
  const bedrock = process.env.CUTOFF_TEXT_PROVIDER === 'bedrock'
  // Bedrock credentials come from the standard AWS variables or the shared config files.
  const aws = bedrock
    ? [
        'AWS_REGION',
        'AWS_DEFAULT_REGION',
        'AWS_ACCESS_KEY_ID',
        'AWS_SECRET_ACCESS_KEY',
        'AWS_SESSION_TOKEN',
        'AWS_PROFILE',
        'AWS_CONFIG_FILE',
        'AWS_SHARED_CREDENTIALS_FILE',
        'HOME',
        'USERPROFILE',
        'CUTOFF_TEXT_PROVIDER',
        'CUTOFF_BEDROCK_MODEL',
      ]
    : []
  const env = Object.fromEntries(
    ['PATH', 'SystemRoot', 'TEMP', 'TMP', 'CUTOFF_META_FILE', ...aws]
      .map((name) => [name, process.env[name]])
      .filter(([, value]) => value !== undefined),
  )
  const proc =
    enabled && (process.env.CUTOFF_META_FILE || bedrock)
      ? fork(new URL('../assist/worker.ts', import.meta.url), [], {
          execArgv: ['--import', 'tsx'],
          serialization: 'advanced',
          silent: true,
          env,
        })
      : undefined
  type Ready = { ready?: boolean; text?: 'meta' | 'bedrock' | null; voice?: 'meta' | null }
  proc?.on('message', (message: Ready & { id?: string; error?: Issue; result?: unknown }) => {
    if (message.ready) {
      const text = message.text ?? null
      const voice = message.voice ?? null
      capabilities = {
        text: !!text && process.env.CUTOFF_TEXT !== 'off',
        voice: !!voice && process.env.CUTOFF_VOICE !== 'off',
        contrast: !!text && process.env.CUTOFF_WONDER !== 'off',
        textProvider: text,
        voiceProvider: voice,
      }
    }
    if (!message.id) return
    const job = jobs.get(message.id)
    if (!job) return
    clearTimeout(job.timer)
    jobs.delete(message.id)
    if (message.error) job.reject(failure(message.error))
    else job.resolve(message.result)
  })
  const offline = () => {
    capabilities = noAssist
    for (const job of jobs.values()) {
      clearTimeout(job.timer)
      job.reject(failure('unavailable'))
    }
    jobs.clear()
  }
  proc?.on('error', offline).on('exit', offline)
  api.get('/assist', (_req, res) => res.json(capabilities))
  api.post(['/assist/draft', '/assist/transcribe'], async (req, res) => {
    const voice = req.path.endsWith('transcribe')
    const input = voice ? undefined : draftInput.parse(req.body)
    const feature = voice ? 'voice' : input?.task === 'contrast' ? 'contrast' : 'text'
    if (!capabilities[feature] || !proc?.connected) throw failure('unavailable')
    if (voice) {
      if (!req.is('audio/wav') || !Buffer.isBuffer(req.body)) throw failure('unsupported')
      try {
        validateAudio(req.body)
      } catch (e) {
        throw failure(e instanceof AssistError ? e.code : 'unsupported')
      }
    }
    if (jobs.size >= 4) throw slow(4)
    const now = clock()
    const user = await current(db, req, now, false)
    const bucket = voice ? 'audio' : 'text'
    await transaction(db, async (c) => {
      await quota(c, bucket, user?.id ?? guardId(req), voice ? 2 : 6, 600000, now)
      await quota(c, bucket + '-net', source(req), voice ? 12 : 36, 600000, now)
      await quota(c, bucket + '-day', 'total', voice ? 48 : 180, DAY, now)
    })
    const result = await new Promise((resolve, reject) => {
      const id = randomUUID()
      const timer = setTimeout(() => {
        jobs.delete(id)
        reject(failure('timeout'))
      }, 7350)
      jobs.set(id, { resolve, reject, timer })
      proc.send({ id, input, audio: voice ? req.body : undefined }, (error) => {
        if (voice) req.body.fill(0)
        if (error) {
          clearTimeout(timer)
          jobs.delete(id)
          reject(failure('unavailable'))
        }
      })
    })
    res.json(result)
  })
  return () => {
    if (proc?.connected) proc.disconnect()
  }
}
