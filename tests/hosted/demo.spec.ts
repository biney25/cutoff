// Exercise the compiled guest build without the Node API or SPA rewrites.
// Run after npm run build:hosted.
import { test, expect } from '@playwright/test'
import express from 'express'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { resolve } from 'node:path'
import { button, click, futureDate, has } from '../browser/flow'

let server: Server
let base: string
test.beforeAll(async () => {
  const app = express()
  const csp = readFileSync('dist/customHttp.yml', 'utf8').match(
    /Content-Security-Policy\s+value: "([^"]+)"/,
  )?.[1]
  if (!csp) throw Error('Missing CSP')
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', csp)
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
      ['fetch', 'xhr'].includes(route.request().resourceType())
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
