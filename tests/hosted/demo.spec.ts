// Exercise the compiled guest build without the Node API or SPA rewrites.
// Run after npm run build:hosted.
import { test, expect } from '@playwright/test'
import express from 'express'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { resolve } from 'node:path'
import { button, click, futureDate, has, snap } from '../browser/flow'

let server: Server
let base: string
let failBinary = false
let binaries = 0
test.beforeAll(async () => {
  const app = express()
  const [csp, workerPolicy] = Array.from(
    readFileSync('dist/customHttp.yml', 'utf8').matchAll(/Content-Security-Policy\s+value: "([^"]+)"/g),
    (m) => m[1],
  )
  if (!csp || !workerPolicy || csp.includes('wasm-unsafe-eval')) throw Error('Missing or unscoped CSP')
  app.use((req, res, next) => {
    if (req.path.endsWith('.wasm')) {
      binaries++
      if (failBinary)
        return res.set('Cache-Control', 'no-store').type('application/wasm').send(Buffer.alloc(0))
    }
    res.setHeader(
      'Content-Security-Policy',
      /^\/assets\/cedar-practice\.worker-[\w-]+\.js$/.test(req.path) ? workerPolicy : csp,
    )
    next()
  })
  for (const route of ['/', '/sample', '/check', '/help', '/privacy', ...accounts]) {
    app.get(route, (_req, res) => res.sendFile('.' + route + '/index.html', { root: resolve('dist') }))
  }
  app.use(express.static('dist', { redirect: false }))
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Expected local TCP port')
  base = 'http://127.0.0.1:' + address.port
})
test.afterAll(async () => {
  server?.closeAllConnections()
  server?.close()
})
test.use({
  reducedMotion: 'reduce',
  channel: process.env.CUTOFF_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined),
  timezoneId: 'Asia/Kolkata',
  locale: 'en-GB',
})
const accounts = ['/trips', '/trips/new', '/account', '/join', '/sign-in', '/create-account', '/recover']
let problems: string[] = []
test.beforeEach(async ({ page }) => {
  problems = []
  page.on('pageerror', (err) => problems.push('page error ' + err.name))
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push('console ' + msg.text().slice(0, 85))
  })
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url())
    if (
      u.origin !== base ||
      u.pathname.startsWith('/v1/') ||
      (['fetch', 'xhr'].includes(route.request().resourceType()) &&
        !/^\/assets\/cedar_wasm_bg-[\w-]+\.wasm$/.test(u.pathname))
    ) {
      problems.push('unexpected request ' + u.pathname)
      return route.abort()
    }
    return route.continue()
  })
})
test.afterEach(async () => {
  expect(problems).toEqual([])
})
test('hosted routes use their own files and never ask for credentials', async ({ page }) => {
  for (const path of ['/', '/sample', '/check', '/help', '/privacy', ...accounts]) {
    const navigation = await page.goto(base + path)
    expect(navigation?.status(), path).toBe(200)
    const h = page.locator('main h1').first()
    await expect(h).toBeVisible()
    await expect(page.locator('input[type=password]')).toHaveCount(0)
    if (accounts.includes(path)) {
      await expect(h).toHaveText('Available in the local version')
      await expect(page.getByRole('link', { name: 'Start a temporary check' })).toHaveAttribute(
        'href',
        '/check',
      )
    }
  }
})
test('the sample can change rules and start a guest check without a sign-in prompt', async ({ page }) => {
  await page.goto(base + '/sample')
  await has(page, '12 minutes left')
  await click(page, 'Follows flight')
  await has(page, 'Check adjusted pickup')
  await expect(page.locator('main')).not.toContainText('80 min late')
  await expect(button(page, 'Save a practice trip')).toHaveCount(0)
  await click(page, 'Check my own plans')
  await expect(page.getByRole('textbox', { name: 'Arrival or booking terms' })).toBeVisible()
})
for (const width of [390, 1440]) {
  test('temporary train flow at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto(base + '/check')
    const input = page.getByRole('textbox', { name: 'Arrival or booking terms' })
    await expect(input).toBeVisible()
    await expect(button(page, 'Speak instead')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /Offer AI/ })).toHaveCount(0)
    const line = 'My train reaches Delhi at 19:00 on ' + futureDate + '.'
    const terms = 'Fixed station pickup by 18:00. Request a pickup change before 17:00.'
    for (const sep of [' ', '\n']) {
      if (sep === '\n') await page.goto(base + '/check')
      await input.fill(line + sep + terms)
      await click(page, 'Find times on this device')
      const eta = page.getByLabel('Arrival · 24 h')
      await expect(eta).toBeVisible()
      await expect(eta).toHaveValue('19:00')
      if (sep === ' ') continue
      await click(page, 'Confirm arrival')
      await has(page, 'Station pickup')
      await expect(button(page, /Review with|What differs/)).toHaveCount(0)
      await page.getByRole('checkbox', { name: /checked this requirement/ }).check()
      await click(page, '20 min')
      await page.getByRole('checkbox', { name: /checked the action/ }).check()
      await click(page, 'Use this booking')
      await has(page, '80 min late')
      await has(page, /Request a pickup change before .*17:00/)
      await expect(button(page, 'Save & share')).toHaveCount(0)
      await click(page, 'Prepare message')
      const msg = page.getByLabel('Message', { exact: true })
      await expect(msg).toHaveValue(/19:20.*18:00/)
      const draft = await msg.inputValue()
      const wa = new URL((await page.getByRole('link', { name: 'Open in WhatsApp' }).getAttribute('href'))!)
      const mail = new URL((await page.getByRole('link', { name: 'Open in email' }).getAttribute('href'))!)
      expect(wa.origin).toEqual('https://wa.me')
      expect(wa.searchParams.get('text')).toEqual(draft)
      expect(mail.protocol).toEqual('mailto:')
      expect(mail.searchParams.get('body')).toEqual(draft)
      await expect(button(page, /Make shorter/)).toHaveCount(0)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(1)
    }
  })
}

for (const width of [320, 390, 810, 1440]) {
  test(
    'a signed-out companion can accept a changed rule and report only once at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      const before = binaries
      await page.goto(base + '/sample')
      await has(page, '12 minutes left')
      expect(binaries).toEqual(before)
      await snap(page, 'guest-sample')
      await page.getByRole('link', { name: 'Try the handoff' }).click()
      await expect(page.getByText('Cedar allows reporting')).toBeVisible({ timeout: 20000 })
      expect(binaries).toBeGreaterThan(before)
      await click(page, '16:55')
      await has(page, '4 minutes left')
      await has(page, 'Cedar blocks reporting')
      await expect(button(page, 'Log a practice request')).toHaveCount(0)
      await snap(page, 'handoff-corrected', width === 390)
      await page.getByText('How Cedar decided').click()
      await has(page, 'Cedar 4.16.0')
      await has(page, 'Dev can read the trip')
      await expect(page.locator('.handoff-proof dd')).toHaveText(['Allow', 'Deny', 'Deny'])
      await snap(page, 'handoff-evidence', width === 1440)
      await click(page, 'Accept 16:55 as Dev')
      await expect(page.locator('.handoff-proof dd')).toHaveText(['Allow', 'Allow', 'Deny'])
      await click(page, 'Log a practice request')
      await has(page, 'Request logged once.')
      await expect(button(page, 'Log a practice request')).toHaveCount(0)
      await click(page, 'Reset handoff')
      await has(page, '12 minutes left')
      await click(page, '17:10')
      await has(page, '19 minutes left')
      await expect(button(page, 'Accept 17:10 as Dev')).toBeEnabled()
      await click(page, '17:00')
      await has(page, 'The original time is back')
      await expect(button(page, 'Accept 17:00 as Dev')).toBeEnabled()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(1)
      await page.reload()
      await expect(page.getByText('Cedar allows reporting')).toBeVisible({ timeout: 20000 })
    },
  )
}

test('an unavailable Cedar asset leaves practice paused until retry', async ({ page }) => {
  // Simulate a truncated static WebAssembly download on this loopback server.
  failBinary = true
  try {
    await page.goto(base + '/sample?handoff=1')
    await expect(page.getByText(/access check couldn’t load/)).toBeVisible({ timeout: 16000 })
    await expect(button(page, 'Log a practice request')).toHaveCount(0)
    await expect(button(page, 'Reset handoff')).toBeDisabled()
  } finally {
    failBinary = false
  }
  await click(page, 'Try again')
  await expect(page.getByText('Cedar allows reporting')).toBeVisible({ timeout: 20000 })
})

test('the editable example uses a future date and accepts 12-hour time without changing the cutoff', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/check')
  await snap(page, 'editable-guest', true)
  await click(page, 'Fill example')
  const source = page.getByRole('textbox', { name: 'Arrival or booking terms' })
  await expect(source).toBeFocused()
  const example = await source.inputValue()
  await expect(button(page, 'Fill example')).toHaveCount(0)
  await source.fill(example + ' Waiting time up to 15 minutes is included.')
  await click(page, 'Find times on this device')
  const arrival = page.getByLabel('Arrival · 24 h')
  await expect(arrival).toHaveValue('19:00')
  const date = await page.getByLabel('Date', { exact: true }).inputValue()
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
  expect(date > today).toBe(true)
  for (const [input, expected] of [
    ['7:30 pm', '19:30'],
    ['12 am', '00:00'],
    ['12 pm', '12:00'],
    ['1900', '19:00'],
    ['7 PM', '19:00'],
  ]) {
    await arrival.fill(input)
    await arrival.press('Tab')
    await expect(arrival).toHaveValue(expected)
  }
  await click(page, 'Confirm arrival')
  await page.getByRole('checkbox', { name: /checked this requirement/ }).check()
  await click(page, '20 min')
  await page.getByRole('checkbox', { name: /checked the action/ }).check()
  await click(page, 'Use this booking')
  await has(page, '80 min late')
  await click(page, 'Prepare message')
  await has(page, 'original booking channel')
  await has(page, 'This check uses the 17:00 cutoff.')
})
