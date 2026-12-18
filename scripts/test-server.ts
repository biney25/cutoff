import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, basename, resolve } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'

if (!process.send) throw Error('Run through the browser test harness.')
// Ask the OS for an available loopback database port for this run.
const probe = createServer()
probe.listen(0, '127.0.0.1')
await once(probe, 'listening')
const addr = probe.address()
if (!addr || typeof addr === 'string') throw Error('No local database port available')
probe.close()
await once(probe, 'close')
const root = resolve(tmpdir())
const dir = mkdtempSync(join(root, 'cutoff-browser-'))
process.env.CUTOFF_DATA_DIR = dir
process.env.CUTOFF_DB_PORT = String(addr.port)
process.env.PORT = '4186'
process.env.CUTOFF_ASSIST = 'off'
delete process.env.CUTOFF_DATABASE_URL
delete process.env.CUTOFF_META_FILE
const { stop, ready } = await import('../apps/api/server')
async function shutdown() {
  await stop()
  if (dirname(dir) === root && /^cutoff-browser-[a-z0-9]{6}$/i.test(basename(dir))) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}
if (!process.connected) await shutdown()
else {
  process.once('disconnect', () => void shutdown())
  process.send(ready ? 'ready' : 'unavailable')
}
