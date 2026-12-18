import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { account, button, click, has, link, practice } from './flow'

test('replace a local recovery key, sign out across tabs, recover and reopen the saved trip', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const user = await account(page)
  await practice(page)
  await expect(page).toHaveTitle('Private trip · Cutoff')
  const target = page.url()
  const second = await context.newPage()
  await second.goto(target)
  await has(second, 'Delhi in the fog')
  await page.bringToFront()
  await link(page, 'Account').click()
  await expect(page).toHaveTitle('Account · Cutoff')
  await expect(button(page, 'Delete account')).toBeDisabled()
  await click(page, 'Replace recovery key')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Current password', { exact: true }).fill(user.password)
  await dialog.getByRole('button', { name: 'Replace recovery key' }).click()
  // Keep the synthetic credential in this test only. Never write it into a screenshot or log.
  const replacement = await dialog.locator('code').innerText()
  await expect(dialog.getByRole('button', { name: 'Continue' })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: /saved my recovery key/ }).check()
  await click(page, 'Continue')
  await click(page, 'Sign out')
  await expect(link(page, 'Sign in')).toBeVisible()
  await expect(second.locator('main')).not.toContainText('Delhi in the fog')
  await link(page, 'Sign in').click()
  await link(page, 'Forgot password?').click()
  const newPass = randomUUID()
  await page.getByLabel('Username', { exact: true }).fill(user.username)
  await page.getByLabel('One-time recovery key', { exact: true }).fill(replacement)
  await page.getByLabel('New password', { exact: true }).fill(newPass)
  await page.getByLabel('Confirm password', { exact: true }).fill(newPass)
  await click(page, 'Replace password')
  await expect(dialog.getByRole('heading', { name: 'Save your recovery key' })).toBeVisible()
  const rotated = await dialog.locator('code').innerText()
  expect(Boolean(rotated && rotated !== replacement)).toBe(true)
  await dialog.getByRole('checkbox', { name: /saved my recovery key/ }).check()
  await click(page, 'Continue')
  await expect(page).toHaveURL(/\/trips$/)
  await page.getByRole('link', { name: /Delhi in the fog/ }).click()
  await expect(page).toHaveURL(target)
  await has(page, 'Advance to 16:50')
})

test('short 640 × 360 CSS viewport keeps the keyboard path to the comparison, evidence and draft', async ({
  browser,
  baseURL,
}) => {
  // 1280 × 720 at 2x effective scale. Use native focus and scroll in the constrained viewport.
  const p = await browser.newPage({
    baseURL,
    viewport: { width: 640, height: 360 },
    deviceScaleFactor: 2,
    hasTouch: true,
  })
  try {
    await p.goto('/')
    await expect(p.locator('.story-track')).toHaveAttribute('data-pinned', 'false')
    await p.locator('main').getByRole('link', { name: 'Try the Delhi example' }).first().press('Enter')
    await has(p, '12 minutes left')
    const fit = async () => {
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      await expect(p.locator('main h1')).toBeVisible()
    }
    await fit()
    await button(p, 'Compare arrival').press('Enter')
    await button(p, '20:45').press('Space')
    await has(p, '25 min late')
    await fit()
    await button(p, 'Cancel preview').press('Enter')
    await button(p, 'Why this decision?').press('Enter')
    await has(p, 'Example terms')
    await fit()
    await button(p, 'Sample message').press('Enter')
    await expect(p.getByLabel('Message', { exact: true })).toHaveValue(/19:20/)
    await fit()
    await button(p, 'Back to booking').press('Enter')
    await has(p, 'Why this decision?')
  } finally {
    await p.context().close()
  }
})
