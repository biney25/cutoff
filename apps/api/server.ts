import { createServer } from 'node:http'
import express from 'express'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { database, sweep } from './db'
import { http } from './http'
import { avpConfigured } from './avp'
import { bedrockModel } from '../assist/bedrock'

const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT ?? 4173)
const origin = `http://localhost:${port}`
const db = await database().catch((error: unknown) => {
  const code = (error as NodeJS.ErrnoException)?.code
  console.error(
    'Database unavailable. Check the local data directory and port.',
    typeof code === 'string' && /^\w{1,20}$/.test(code) ? code : '',
  )
  return null
})
const server = createServer()
const { app, close, ready } = await http({
  db: db?.pool ?? null,
  origin,
  dev,
  live: process.env.CUTOFF_ASSIST !== 'off',
})
let vite: import('vite').ViteDevServer | undefined
if (dev) {
  vite = await (
    await import('vite')
  ).createServer({ server: { middlewareMode: true, ws: { server } }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  const file = resolve('dist/index.html')
  if (!existsSync(file)) throw new Error('Run npm run build before starting the service.')
  app.use('/assets', express.static(resolve('dist/assets'), { immutable: true, maxAge: '1y' }))
  app.use(express.static(resolve('dist'), { index: false }))
  app.get(/.*/, (req, res) => {
    if (!req.accepts('html') || req.path.startsWith('/assets/') || req.path.includes('.'))
      return res.status(404).end()
    // Resolve the fixed entry inside the public directory, even when its
    // parent is a hidden checkout. Keep Express's dotfile rules for requests.
    res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: resolve('dist') })
  })
}
const cleanup = () => db && sweep(db.pool).catch(() => console.error('Retention sweep deferred'))
await cleanup()
const timer = setInterval(cleanup, 15 * 60000).unref()
server.on('request', app)
let closing: Promise<void> | undefined
export function stop() {
  return (closing ??= (async () => {
    clearInterval(timer)
    server.close()
    close()
    await vite?.close()
    await db?.stop()
  })())
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
server.listen(port, '127.0.0.1')
try {
  await once(server, 'listening')
  if (ready && process.env.CUTOFF_ASSIST !== 'off' && process.env.CUTOFF_TEXT_PROVIDER === 'bedrock') {
    console.log(
      bedrockModel()
        ? 'Amazon Bedrock selected. Live access has not been checked.'
        : 'Text assistance is off. Choose a supported CUTOFF_BEDROCK_MODEL for your region.',
    )
  }
  const aws = ready && avpConfigured() ? ' · Verified Permissions preview' : ''
  console.log(`Cutoff · ${origin} · ${ready ? 'local PostgreSQL + Cedar' : 'guest only'}${aws}`)
} catch (error) {
  await stop()
  throw error
}
export { ready }
