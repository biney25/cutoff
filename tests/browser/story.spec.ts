import { test, expect } from '@playwright/test'
import { button, click, has } from './flow'
import { mkdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
const base = '.evidence/story/'
mkdirSync(base, { recursive: true })
for (const [w, h] of [
  [1440, 900],
  [1280, 720],
  [1024, 640],
  [810, 960],
  [390, 844],
  [320, 668],
]) {
  test('Delhi story at ' + w + ' × ' + h, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.name))
    await page.goto('/')
    await expect(page.locator('h1')).toContainText('Your flight is late.')
    await page.evaluate(() => document.fonts.ready)
    const capture = async (name: string) => {
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      await page.screenshot({ path: base + w + '-' + name + '.png' })
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name)
        .toBeLessThanOrEqual(0)
    }
    await capture('hero')
    expect(await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily)).toContain(
      'Plus Jakarta Sans',
    )
    const track = page.locator('#pinned-scene')
    const pinned = await track.getAttribute('data-pinned')
    if (w >= 1280) expect(pinned).toBe('true')
    const seek = async (n: number) => {
      await track.evaluate((node, p) => {
        const header = document.querySelector('header')!.offsetHeight
        window.scrollTo({
          top:
            node.getBoundingClientRect().top +
            window.scrollY -
            header +
            (node.clientHeight - (innerHeight - header)) * p,
          behavior: 'instant',
        })
      }, n)
      await capture(String(n))
    }
    const view = async (selector: string) => {
      await page
        .locator(selector)
        .first()
        .evaluate((el) => scrollTo(0, scrollY + el.getBoundingClientRect().top - 100))
      await capture(selector.slice(1))
    }
    if (pinned === 'true') {
      const distance = await track.evaluate(
        (node) => node.clientHeight - node.querySelector<HTMLElement>('.story-stage')!.clientHeight,
      )
      expect(distance).toBeGreaterThanOrEqual(5 * h)
      const fullyVisible = async (selector: string) =>
        expect(page.locator(selector)).toHaveCSS('opacity', '1')
      for (const p of [0.05, 0.195]) {
        await seek(p)
        await fullyVisible('.story-flight')
      }
      for (const p of [0.265, 0.32, 0.355]) {
        await seek(p)
        await fullyVisible('.story-transfer')
      }
      for (const p of [0.425, 0.48]) {
        await seek(p)
        await fullyVisible('.story-axis')
        await expect(button(page, 'Original (17:35)')).toHaveAttribute('aria-pressed', 'true')
      }
      await seek(0.57)
      await expect(page.locator('.story-axis')).toHaveAttribute('data-moving', 'true')
      for (const p of [0.62, 0.705]) {
        await seek(p)
        await fullyVisible('.story-axis')
        await expect(button(page, 'Delayed (19:20)')).toHaveAttribute('aria-pressed', 'true')
      }
    } else {
      await view('.story-flight')
      await view('.story-axis')
    }
    await click(page, 'Original (17:35)')
    await has(page, 'Ready outside at 17:35')
    await click(page, 'Delayed (19:20)')
    await has(page, 'Ready outside at 19:20')
    if (pinned === 'true') {
      for (const p of [0.89, 0.985, 0.9]) {
        await seek(p)
        await expect(page.locator('.story-deadline')).toHaveCSS('opacity', '1')
        await expect(button(page, /Show exact pickup lines/)).toBeInViewport()
      }
    } else await view('.story-deadline')
    await click(page, /Show exact pickup lines/)
    await expect(page.locator('#pickup-evidence')).toBeVisible()
    await capture('open')
    await click(page, /Hide exact pickup lines/)
    await view('#outcomes')
    await click(page, /Show booking line/)
    await expect(page.locator('#hotel-evidence')).toBeVisible()
    await view('.story-draft')
    const field = page.getByLabel('Example draft for airport pickup')
    await field.fill('Can we move the pickup?')
    await expect(field).toHaveValue('Can we move the pickup?')
    expect(errors).toEqual([])
    if (w === 1440 || w === 390) {
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect.soft(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    }
  })
}
test('reduced motion and keyboard access keep the whole explanation in normal reading order', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.story-track')).toHaveAttribute('data-pinned', 'false')
  await expect(page.locator('.story-layer[inert]')).toHaveCount(0)
  await button(page, 'Original (17:35)').press('Enter')
  await has(page, 'Ready outside at 17:35')
  await page.getByRole('link', { name: 'Skip to outcomes ↓' }).press('Enter')
  await expect(page.locator('#outcomes')).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'One booking needs action.' })).toBeInViewport()
})
