/** A closed, synthetic benchmark. There is no remote target or live assistant option. */
import { strict as assert } from 'node:assert'
import { platform, arch, cpus, release } from 'node:os'
import { Browser, harness } from '../tests/harness'
import { MINUTE } from '../packages/domain/time'

type Session = { browser: Browser; path: string; shared: boolean }
async function run() {
  const started = performance.now()
  const server = await harness(54867)
  const dbStart = Math.round(performance.now() - started)
  const sessions: Session[] = []
  try {
    console.log(
      JSON.stringify({
        platform: platform(),
        arch: arch(),
        release: release(),
        cpu: cpus()[0].model,
        node: process.version,
        dbStart,
        route: 'authorized trip reads, loopback',
      }),
    )
    async function fixture(shared: boolean) {
      const browser = new Browser(server.origin)
      await browser.register()
      const { trip } = await browser.practice()
      const path = '/trips/' + trip.id
      sessions.push({ browser, path, shared })
      if (shared) {
        const friend = new Browser(server.origin)
        await friend.register()
        const link = await browser.write(path + '/invite', { consent: true }, trip.rev)
        await friend.write('/join', { trip: trip.id, secret: link.invite, consent: true })
        sessions.push({ browser: friend, path, shared })
      }
    }
    async function read(s: Session) {
      const start = performance.now()
      const data = await s.browser.get(s.path)
      assert.equal(data.trip.shared, s.shared)
      assert.equal(data.trip.bookings.length, 3)
      return performance.now() - start
    }
    await fixture(true)
    await fixture(true)
    for (const [size, rounds] of [
      [5, 20],
      [25, 5],
      [100, 3],
    ]) {
      while (sessions.length < size) {
        // Fixture creation only. Separate the two signup batches in test time.
        if (sessions.length === 50) server.advance(11 * MINUTE)
        await fixture(false)
      }
      const batch = () => Promise.all(sessions.map(read))
      const cold = await batch()
      const warm: number[] = []
      for (let n = 0; n < rounds; n++) warm.push(...(await batch()))
      warm.sort((a, b) => a - b)
      const pct = (q: number) => +warm[Math.ceil(warm.length * q) - 1].toFixed(1)
      console.log(
        JSON.stringify({
          sessions: size,
          trips: new Set(sessions.map((s) => s.path)).size,
          firstBatchMaxMs: +Math.max(...cold).toFixed(1),
          warmReads: warm.length,
          p50Ms: pct(0.5),
          p95Ms: pct(0.95),
          maxMs: pct(1),
        }),
      )
    }
  } finally {
    await server.stop()
  }
}
await run()
