import { type Page, type Browser, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'

// Personal checks use service time, unlike the frozen 19 December practice trip.
export const futureDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
}).format(Date.now() + 3 * 86400000)
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
export const click = async (page: Page, name: string | RegExp) => button(page, name).click()
export const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
export const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { name, exact: typeof name === 'string' })
export const has = async (page: Page, words: string | RegExp) =>
  expect(page.locator('main')).toContainText(words)
export async function open(browser: Browser, baseURL: string, width = 1440) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height: width < 1024 ? 844 : 900 },
    locale: 'en-GB',
    timezoneId: 'Asia/Kolkata',
    reducedMotion: 'reduce',
    hasTouch: width < 600,
  })
  const page = await context.newPage()
  return page
}
export async function account(page: Page, fromHere = false) {
  const username = 'traveler-' + randomUUID().slice(0, 8)
  const password = randomUUID()
  if (!fromHere) await page.goto('/create-account')
  else await link(page, 'Create an account').click()
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await click(page, 'Create an account')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('checkbox', { name: /saved my recovery key/ }).check()
  await click(page, 'Continue')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return { username, password }
}
export async function practice(page: Page) {
  await click(page, 'Save a practice trip')
  await has(page, 'Advance to 16:50')
}
export async function setETA(page: Page, time = '19:00') {
  await click(page, 'Compare arrival')
  await click(page, time)
  await has(page, 'Ready about 19:20')
  await click(page, 'Apply shared arrival')
  await has(page, '12 minutes left')
}
export async function invitation(owner: Page) {
  await link(owner, 'People').click()
  await owner.getByRole('checkbox', { name: /understand the full trip/ }).check()
  await click(owner, 'Create invite link')
  await owner.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  await click(owner, 'Copy invite link')
  await has(owner, 'Link copied')
  const value = await owner.evaluate(() => navigator.clipboard.readText())
  await owner.evaluate(() => navigator.clipboard.writeText(''))
  return value
}
export async function join(friend: Page, href: string) {
  await friend.goto(href)
  await expect(friend).toHaveURL(/\/join$/)
  await expect(friend.locator('main')).not.toContainText('Delhi in the fog')
  await friend.getByRole('checkbox', { name: /understand what/ }).check()
  await click(friend, 'Join trip')
  await has(friend, 'Companion · Shared')
}
export async function snap(page: Page, label: string, axe = false) {
  mkdirSync('.evidence/screens', { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByText('We couldn’t display this page')).toHaveCount(0)
  await expect(page.locator('main h1')).toHaveCount(1)
  const width = page.viewportSize()!.width
  expect
    .soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), label)
    .toBeLessThanOrEqual(0)
  await page.screenshot({
    path: '.evidence/screens/' + label + '-' + width + '.png',
    fullPage: true,
    animations: 'disabled',
  })
  if (axe) {
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect
      .soft(
        scan.violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => n.target)]),
        label,
      )
      .toEqual([])
  }
}
