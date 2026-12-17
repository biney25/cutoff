import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mkdirSync } from 'node:fs'

const paths = [
  '/',
  '/sample',
  '/check',
  '/help',
  '/privacy',
  '/sign-in',
  '/create-account',
  '/recover',
  '/join',
  '/unavailable',
]
for (const width of [1440, 390, 320, 810])
  test('public routes and reflow at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.name))
    mkdirSync('.evidence/screens', { recursive: true })
    for (const path of paths) {
      await page.goto(path)
      await page.locator('main h1').first().waitFor()
      await page.evaluate(() => document.fonts.ready)
      await expect(page.getByText('We couldn’t display this page')).toHaveCount(0)
      await page.screenshot({
        path: '.evidence/screens/' + (path.slice(1) || 'home') + '-' + width + '.png',
        fullPage: true,
      })
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect.soft(extra, path).toBeLessThanOrEqual(0)
      if (width === 390) {
        const scan = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
        expect
          .soft(
            scan.violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => n.target)]),
            path,
          )
          .toEqual([])
      }
      expect.soft(errors, path).toEqual([])
    }
  })
