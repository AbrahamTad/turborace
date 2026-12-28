import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockSupabase } from './supabase-fixture'

test('missing and damaged car images show a text on the results screen', async ({ page }) => {
  await mockSupabase(page)
  // Break only the <img> requests, so the game itself can still load the cars.
  await page.route(/\/assets\/opponent-(teal|silver)\.webp$/, route => {
    if (route.request().resourceType() !== 'image') return route.continue()
    return route.request().url().includes('teal')
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: 'image/webp', body: 'damaged image' })
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Start race' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
  await page.keyboard.down('ArrowUp')
  await expect(page.getByRole('heading', { name: /Race Complete|Victory!/ })).toBeFocused({ timeout: 90_000 })
  await page.keyboard.up('ArrowUp')

  const standings = page.getByRole('region', { name: 'Standings' })
  await standings.scrollIntoViewIfNeeded()
  for (const driver of ['Teal', 'Silver']) {
    const card = standings.getByRole('listitem').filter({ hasText: driver })
    await expect(card.getByText('Car image unavailable')).toBeVisible()
    await expect(card.locator('img')).toHaveCount(0)
  }
  await expect(standings.locator('img')).toHaveCount(2)

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const { violations } = await new AxeBuilder({ page }).include('.race-screen--finished')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(violations).toEqual([])
    await page.locator('.race-screen--finished').screenshot({ path: test.info().outputPath(`results-${width}.png`) })
  }
})
