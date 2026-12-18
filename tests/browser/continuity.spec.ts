import { test, expect } from '@playwright/test'
import { button, click, has, link, futureDate } from './flow'

test('a corrected arrival retains separate excerpts once, including across back and layout changes', async ({
  page,
}) => {
  await page.goto('/check')
  await click(page, 'Paste terms separately')
  const terms = 'Fixed pickup by 18:00. Request changes before 17:00.'
  const update = 'I land in Delhi at 19:00 on ' + futureDate
  await page.getByLabel('Arrival update', { exact: true }).fill(update)
  await page.getByLabel('Booking excerpt 1').fill(terms)
  await click(page, 'Find times on this device')
  await has(page, '1 booking excerpt is ready')
  await click(page, 'Your update')
  await expect(page.getByLabel('Booking excerpt 1')).toHaveValue(terms)
  await page.getByLabel('Arrival update', { exact: true }).fill(update.replace('19:00', '19:55'))
  await click(page, 'Find times on this device')
  await has(page, '1 booking excerpt is ready')
  await expect(page.getByLabel('Arrival · 24 h')).toHaveValue('19:55')
  await page.goBack()
  await click(page, 'One text box')
  await expect(page.getByLabel('Arrival or booking terms')).toHaveValue(
    update.replace('19:00', '19:55') + '\n' + terms,
  )
})

test('mobile menu supports the keyboard, escape, touch and return navigation', async ({
  browser,
  baseURL,
}) => {
  const p = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true })
  try {
    await p.goto('/check')
    const trigger = button(p, 'Open navigation')
    await trigger.press('Enter')
    await expect(link(p, 'Check my trip')).toBeFocused()
    await p.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await trigger.tap()
    await link(p, 'Delhi example').tap()
    await has(p, '12 minutes left')
    await p.goBack()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await p.setViewportSize({ width: 390, height: 392 })
    const textarea = p.getByLabel('Arrival or booking terms')
    await textarea.tap()
    await textarea.fill('I land at seven in Delhi')
    await button(p, 'Find times on this device').tap()
    await has(p, '07:00')
    await expect(p.getByLabel('Arrival · 24 h')).toHaveValue('')
    await button(p, '19:00').tap()
    await expect(p.getByLabel('Arrival · 24 h')).toHaveValue('19:00')
  } finally {
    await p.context().close()
  }
})

test('no art crosses the screen during narrow-screen transitions', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 668 })
  for (const path of ['/privacy', '/check', '/sign-in', '/recover', '/sample', '/help', '/join']) {
    await page.goto(path)
    await page.locator('main h1').first().waitFor()
    const extra = await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].filter((i) => i.loading !== 'lazy').map((i) => i.decode()))
      const list = document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity)
      list.forEach((a) => a.pause())
      let result = 0
      for (const fraction of [0, 0.1, 0.33, 0.5, 0.75, 1]) {
        for (const a of list) a.currentTime = fraction * Number(a.effect?.getComputedTiming().endTime)
        result = Math.max(result, document.documentElement.scrollWidth - innerWidth)
      }
      return result
    })
    expect.soft(extra, path).toBe(0)
    expect(
      await page
        .locator('h1')
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily),
    ).toContain('Plus Jakarta Sans')
  }
})
