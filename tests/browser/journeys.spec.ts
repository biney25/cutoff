import { test, expect } from '@playwright/test'
import {
  account,
  futureDate,
  button,
  click,
  has,
  heading,
  link,
  open,
  practice,
  setETA,
  invitation,
  join,
  snap,
} from './flow'

const update = `I land in Delhi at 19:00 on ${futureDate}.\nFixed pickup by 18:00. Request a pickup change before 17:00.`
test('sample makes no API calls and cannot create an adjusted pickup miss', async ({ page }) => {
  const urls: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/v1/')) urls.push('API')
  })
  await page.goto('/sample')
  await has(page, '12 minutes left')
  await click(page, 'Follows flight')
  await has(page, 'Check adjusted pickup')
  await expect(page.locator('main')).not.toContainText('80 min late')
  await click(page, 'Reset example')
  await click(page, 'Compare arrival')
  await click(page, '20:45')
  await has(page, '21:55')
  await has(page, '25 min late')
  await page.getByRole('checkbox', { name: /separate ride/ }).uncheck()
  await has(page, 'Check whether you need to act')
  await snap(page, 'sample-compare', true)
  await click(page, 'Use this example')
  await has(page, '185 min late')
  await click(page, 'Reset example')
  await click(page, 'Sample message')
  await expect(page.getByLabel('Message', { exact: true })).toHaveAttribute('readonly', '')
  await click(page, 'Shorter version')
  expect(urls).toEqual([])
})

for (const width of [390, 1440])
  test('personal check to message and explicit private save at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto('/')
    await page.locator('main').getByRole('link', { name: 'Check my trip', exact: true }).first().click()
    const input = page.getByLabel('Arrival or booking terms')
    await expect(input).toBeFocused()
    await input.fill(update)
    await expect(input).toHaveValue(update)
    await click(page, 'Find times on this device')
    await expect(page.getByLabel('Arrival · 24 h')).toHaveValue('19:00')
    await snap(page, 'arrival', width === 390)
    await click(page, 'Confirm arrival')
    await expect(button(page, 'Edit details')).toBeVisible()
    await snap(page, 'review', width === 390)
    await page.getByRole('checkbox', { name: /checked this requirement/ }).check()
    await click(page, '20 min')
    await page.getByRole('checkbox', { name: /checked the action/ }).check()
    await click(page, 'Use this booking')
    await has(page, '80 min late')
    await snap(page, 'personal', width === 390)
    await click(page, 'Prepare message')
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue(/19:20.*18:00/)
    await page.getByLabel('Message', { exact: true }).fill('Can you confirm the change?')
    const share = page.getByRole('group', { name: 'Open this draft in another app' })
    await expect(share.getByRole('link', { name: 'Open in WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/?text=Can%20you%20confirm%20the%20change%3F',
    )
    await expect(share.getByRole('link', { name: 'Open in email' })).toHaveAttribute(
      'href',
      /^mailto:\?subject=Delayed%20arrival%3A%20.+&body=Can%20you%20confirm%20the%20change%3F$/,
    )
    await snap(page, 'message', width === 390)
    await page.goBack()
    await expect(page.getByRole('dialog', { name: 'Discard your draft?' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Can you confirm the change?')
    await click(page, 'Back to booking')
    await click(page, 'Discard')
    await click(page, 'All decisions')
    await click(page, 'Save & share')
    await snap(page, 'save', width === 390)
    await page.getByRole('checkbox', { name: /Keep this reviewed subset/ }).check()
    await click(page, 'Continue to sign in')
    await account(page, true)
    await has(page, 'Saving privately as')
    await click(page, 'Save trip')
    await link(page, 'Continue alone').click()
    await has(page, '80 min late')
    await page.reload()
    await has(page, '80 min late')
    await snap(page, 'normal', width === 390)
  })

test('profile isolation, corrected terms, Cedar denial, new acceptance and one report', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150000)
  const o = await open(browser, baseURL!),
    f = await open(browser, baseURL!, 390),
    x = await open(browser, baseURL!)
  try {
    await account(o)
    await account(f)
    await account(x)
    await snap(o, 'trips-empty', true)
    await practice(o)
    await snap(o, 'practice-before', true)
    await setETA(o)
    const path = o.url()
    await x.goto(path)
    await has(x, 'Trip unavailable')
    await expect(x.locator('main')).not.toContainText('Delhi')
    const href = await invitation(o)
    await join(f, href)
    await link(o, 'Decisions').click()
    await click(o, 'Refresh')
    await click(o, 'Assign companion')
    await click(o, 'Save assignment')
    await has(o, 'Waiting for companion')
    await click(o, 'Advance to 16:50')
    await has(o, 'Advance to 16:51')
    await click(f, 'Refresh')
    await click(f, 'I’ll handle it')
    await click(f, 'I’ll handle it before 17:00')
    await has(f, 'Acknowledged · still open')
    await snap(f, 'acknowledged', true)
    await click(o, 'Refresh')
    await has(o, 'Acknowledged · still open')
    await click(o, 'Advance to 16:51')
    await has(o, 'Advance to 16:55')
    await click(o, 'Why this decision?')
    await click(o, 'Edit booking terms')
    await click(o, 'Load 16:55 correction')
    await o.getByRole('checkbox', { name: /checked this requirement/ }).check()
    await o.getByRole('checkbox', { name: /checked the action/ }).check()
    await click(o, 'Save booking')
    await has(o, '4 minutes left')
    await snap(o, 'correction', true)
    await click(f, 'Refresh')
    await has(f, '4 minutes left')
    await expect(button(f, 'Record what happened')).toHaveCount(0)
    await click(f, 'Why this decision?')
    await f.getByText('View access check').click()
    await has(f, 'Report · Deny')
    await snap(f, 'deny', true)
    await click(f, 'Review new deadline')
    await click(f, 'I’ll handle it before 16:55')
    await has(f, 'Report · Allow')
    await snap(f, 'allow', true)
    await click(f, 'Record what happened')
    await expect(button(f, 'Confirm report')).toBeDisabled()
    await f.getByRole('radio', { name: 'I requested a change' }).check()
    await click(f, 'Confirm report')
    await has(f, 'Waiting for reply')
    await o.reload()
    await has(o, 'Waiting for reply')
    await has(o, 'Provider status unknown')
    await snap(o, 'reported', true)
    await link(o, 'History').click()
    await expect(heading(o, 'Traveler report')).toHaveCount(1)
    await snap(o, 'history', true)
    await heading(o, 'Deadline changed').click()
    await has(o, 'Earlier acceptance superseded')
    await snap(o, 'history-detail', true)
    await link(o, 'People').click()
    await snap(o, 'people', true)
    await click(o, 'Remove companion')
    await click(o, 'Remove')
    await has(o, 'Companion spot open')
    await click(f, 'Refresh')
    await has(f, 'Trip unavailable')
    await expect(f.locator('main')).not.toContainText('pickup')
  } finally {
    await Promise.all([o, f, x].map((page) => page.context().close()))
  }
})

test('practice runs the shipped policy without calling a private endpoint', async ({ page }) => {
  const api: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/v1/')) api.push(req.method())
  })
  await page.goto('/sample?handoff=1')
  await expect(page.getByText('Cedar allows reporting')).toBeVisible({ timeout: 20000 })
  await click(page, '16:55')
  await has(page, 'Cedar blocks reporting')
  await click(page, 'Accept 16:55 as Dev')
  await has(page, 'Cedar allows reporting')
  await click(page, 'Log a practice request')
  await has(page, 'Request logged once.')
  await link(page, 'Delhi example').last().click()
  await has(page, '12 minutes left')
  expect(api).toEqual([])
})
