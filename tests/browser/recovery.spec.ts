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

test('temporary draft survives offline editing and clears on reload', async ({ page, context }) => {
  await page.goto('/check')
  const input = page.getByLabel('Arrival or booking terms')
  const words = `I land in Mumbai at 19:00 on ${futureDate}. Fixed pickup by 18:00. Request a change before 17:00.`
  await input.fill(words)
  await context.setOffline(true)
  await click(page, 'Find times on this device')
  await click(page, 'Confirm arrival')
  await page.getByRole('checkbox', { name: /checked this requirement/ }).check()
  await click(page, '20 min')
  await page.getByRole('checkbox', { name: /checked the action/ }).check()
  await click(page, 'Use this booking')
  await has(page, 'Device time')
  await has(page, '80 min late')
  await click(page, 'Prepare message')
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue(/19:20/)
  await context.setOffline(false)
  await page.reload()
  await has(page, 'A temporary check clears on reload')
  await expect(input).toHaveValue('')
  await expect(page.locator('main')).not.toContainText('Mumbai')
})

test('an interrupted create reconciles against a real durable receipt', async ({ page }) => {
  await account(page)
  let attempts = 0,
    receipt = 0
  page.on('request', (req) => {
    if (req.url().includes('/v1/operations/')) receipt++
  })
  await page.route('**/v1/trips', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    attempts++
    const upstream = await route.fetch()
    expect(upstream.status()).toBe(201)
    await route.abort('connectionfailed')
  })
  await practice(page)
  expect(attempts).toBe(1)
  expect(receipt).toBe(1)
  await link(page, 'History').click()
  await expect(heading(page, 'Practice trip created')).toHaveCount(1)
})
test('a visible companion gets an automatic read and an offline screen cannot write', async ({
  browser,
  baseURL,
}) => {
  const owner = await open(browser, baseURL!),
    friend = await open(browser, baseURL!, 390)
  try {
    await account(owner)
    await account(friend)
    await practice(owner)
    const href = await invitation(owner)
    await join(friend, href)
    await link(owner, 'Decisions').click()
    const at = Date.now()
    await setETA(owner)
    await expect(friend.locator('main')).toContainText('12 minutes left', { timeout: 20000 })
    const delay = Date.now() - at
    console.log('Companion saw the changed ETA in ' + delay + ' ms from beginning the preview.')
    await friend.context().setOffline(true)
    await has(friend, 'refresh before acting')
    await snap(friend, 'stale', true)
    await click(friend, 'Compare arrival')
    await click(friend, '20:45')
    await has(friend, 'Only the owner can apply')
    await expect(button(friend, 'Apply shared arrival')).toHaveCount(0)
    await friend.context().setOffline(false)
    await click(friend, 'Cancel preview')
    await friend.reload()
    await has(friend, '12 minutes left')
  } finally {
    await Promise.all([owner, friend].map((p) => p.context().close()))
  }
})
test('outage, expired sign-in, stale private message, unauthorized data removed', async ({
  page,
  context,
}) => {
  await account(page)
  await practice(page)
  await setETA(page)
  await click(page, 'Prepare message')
  const edit = page.getByLabel('Message', { exact: true })
  await edit.fill('I have edited the draft.')
  const owner2 = await context.newPage()
  const home = page.url().split('/bookings')[0]
  await owner2.goto(home)
  await click(owner2, 'Advance to 16:50')
  await has(owner2, 'Advance to 16:51')
  await page.bringToFront()
  await click(page, 'Refresh')
  await has(page, 'Don’t send an old copy')
  await expect(button(page, 'Copy message')).toHaveCount(0)
  await page.route('**/v1/trips/*', (route) => route.abort('failed'))
  await click(page, 'Refresh')
  await has(page, 'refresh before acting')
  await page.unroute('**/v1/trips/*')
  await context.clearCookies()
  await page.reload()
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(page.locator('main')).not.toContainText('Delhi in the fog')
})
test('guest draft discard, privacy screening, keyboard and denied mic', async ({ page }) => {
  await page.goto('/check')
  await page.getByLabel('Arrival or booking terms').fill('My booking code TEST000999')
  await has(page, 'Remove names')
  await expect(button(page, 'Find times on this device')).toBeDisabled()
  await link(page, 'Delhi example').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('Arrival or booking terms')).toHaveValue(/TEST000999/)
  await click(page, 'Speak instead')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText(/unavailable|turn|20 seconds|browser/i)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Speak instead')).toBeFocused()
  await click(page, 'Start over')
  await click(page, 'Discard')
  await expect(page.getByLabel('Arrival or booking terms')).toHaveValue('')
})
test('invitation scope, same-tab signup, remove, leave, and private settings deletion', async ({
  browser,
  baseURL,
}) => {
  const p = await open(browser, baseURL!, 390),
    f = await open(browser, baseURL!)
  try {
    const alice = await account(p)
    await practice(p)
    const href = await invitation(p)
    await f.goto(href)
    await expect(f).toHaveURL(/\/join$/)
    await click(f, 'Sign in to continue')
    await account(f, true)
    await expect(f).toHaveURL(/\/join$/)
    await f.getByRole('checkbox', { name: /understand what/ }).check()
    await click(f, 'Join trip')
    await has(f, 'Companion · Shared')
    await link(f, 'People').click()
    await click(f, 'Leave trip')
    await click(f, 'Leave')
    await expect(f).toHaveURL(/\/trips$/)
    await p.reload()
    await has(p, 'Companion spot open')
    await link(p, 'Trip settings').click()
    await snap(p, 'settings', true)
    await p.getByLabel('Title', { exact: true }).fill('New Delhi winter')
    await click(p, 'Save details')
    await has(p, 'New Delhi winter')
    await link(p, 'Trip settings').click()
    await p.getByLabel(/to confirm/).fill('New Delhi winter')
    await click(p, 'Delete trip permanently')
    await expect(p).toHaveURL(/\/trips$/)
    await link(p, 'Account').click()
    await snap(p, 'account', true)
    await click(p, 'Delete account')
    await p.getByLabel('Current password', { exact: true }).fill(alice.password)
    await p.getByRole('checkbox', { name: /understand my account/ }).check()
    await p.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click()
    await expect(p).toHaveURL(baseURL! + '/')
    await expect(link(p, 'Sign in')).toBeVisible()
  } finally {
    await p.context().close()
    await f.context().close()
  }
})
