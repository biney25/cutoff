import { fork } from 'node:child_process'
import { once } from 'node:events'

// Playwright kills the whole webServer tree on Windows. Disconnecting a private
// IPC channel lets pg_ctl checkpoint this test database and release its port.
export default async function setup() {
  const child = fork('scripts/test-server.ts', [], {
    execArgv: ['--import', 'tsx'],
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  })
  const done = once(child, 'exit')
  const close = async () => {
    if (child.connected) child.disconnect()
    const [code] = await done
    if (code !== 0) throw Error('Browser test service stopped unexpectedly')
  }
  const controller = AbortSignal.timeout(60000)
  try {
    const state = await Promise.race([
      once(child, 'message', { signal: controller }).then(([value]) => value),
      done.then(() => 'closed'),
    ])
    if (state !== 'ready') throw Error('Test service could not open its isolated database')
  } catch (error) {
    await close()
    throw error
  }
  return close
}
