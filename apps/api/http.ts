import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { randomUUID } from 'node:crypto'
import { ZodError } from 'zod'
import { type Db } from './db'
import { identity, verifyGuard, quota, source } from './identity'
import { trips } from './trips'
import { validateBundle, engine, bundleId } from './policy'
import { assistance } from './assist'
import { Problem, unavailable } from './errors'
import { VERSION } from '../../packages/domain/types'

type Options = { db: Db | null; origin: string; clock?: () => number; live?: boolean; dev?: boolean }
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let problem = unavailable()
  if (err instanceof Problem) problem = err
  else if (err instanceof ZodError) {
    const issue = err.issues[0]
    const custom = issue?.code === 'custom'
    problem = new Problem(
      422,
      'input',
      custom ? issue.message : 'Check the highlighted details and try again.',
      String(issue?.path[0] ?? ''),
    )
  } else if (err?.type === 'entity.too.large')
    problem = new Problem(413, 'limit', 'That input is too long. Shorten the excerpt or recording.')
  else if (err?.type === 'entity.parse.failed')
    problem = new Problem(400, 'format', 'Check the request format.')
  if (problem.retryAfter) res.set('Retry-After', String(problem.retryAfter))
  res
    .status(problem.status)
    .json({
      code: problem.code,
      message: problem.message,
      field: problem.field,
      retryAfter: problem.retryAfter,
      ref: randomUUID().slice(0, 8),
    })
}

export async function http({ db, origin, clock = Date.now, live = false, dev = false }: Options) {
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: dev ? ["'self'", "'unsafe-inline'"] : ["'self'"],
          styleSrc: dev ? ["'self'", "'unsafe-inline'"] : ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          baseUri: ["'none'"],
          workerSrc: ["'self'"],
        },
      },
      strictTransportSecurity: false,
      referrerPolicy: { policy: 'no-referrer' },
      frameguard: { action: 'deny' },
    }),
  )
  app.use((req, res, next) => {
    res.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self), payment=()')
    if (req.get('host') !== new URL(origin).host) return res.status(403).end()
    // Only the dedicated practice worker needs WebAssembly. Keep the main page policy unchanged.
    if (
      /^\/assets\/cedar-practice\.worker-[\w-]+\.js$/.test(req.path) ||
      (dev && req.path === '/cedar-practice.worker.ts')
    ) {
      res.set(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'; base-uri 'none'",
      )
    }
    next()
  })
  const api = express.Router()
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })
  api.get('/time', (_req, res) => res.json({ now: clock() }))
  let close = () => {}
  let ready = false
  if (db)
    try {
      validateBundle()
      await db.query('SELECT 1')
      ready = true
    } catch {
      ready = false
    }
  if (ready && db) {
    api.get('/ready', async (_req, res) => {
      await db.query('SELECT 1')
      res.json({ version: VERSION, engine, bundleId })
    })
    const small = express.json({ limit: '8kb', inflate: false })
    const medium = express.json({ limit: '12kb', inflate: false })
    const large = express.json({ limit: '24kb', inflate: false })
    const audio = express.raw({ type: 'audio/wav', limit: '1mb', inflate: false })
    api.use(async (req, res, next) => {
      if (['GET', 'HEAD'].includes(req.method)) {
        next()
        return
      }
      if (req.get('origin') !== origin || req.get('sec-fetch-site') === 'cross-site')
        throw new Problem(403, 'origin', 'Open Cutoff in its original tab.')
      verifyGuard(req)
      await quota(db, 'net', source(req), 300, 60000, clock())
      const isAudio = req.path === '/assist/transcribe'
      if (!req.is(isAudio ? 'audio/wav' : 'application/json'))
        throw new Problem(400, 'format', 'Unsupported request format.')
      const parser = isAudio
        ? audio
        : req.path === '/assist/draft'
          ? medium
          : req.path === '/trips'
            ? large
            : small
      parser(req, res, next)
    })
    await identity(api, db, clock)
    trips(api, db, clock)
    close = assistance(api, db, clock, live)
    api.use((_req, res) => res.status(404).json({ code: 'missing', message: 'Page unavailable.' }))
  } else
    api.use(() => {
      throw unavailable()
    })
  api.use(errorHandler)
  app.use('/v1', api)
  return { app, close, ready }
}
