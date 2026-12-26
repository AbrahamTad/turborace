import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Response } from '@playwright/test'
import { build, createServer, preview, type PreviewServer, type ViteDevServer } from 'vite'
import { mockSupabase } from './supabase-fixture'

const cars = [
  { driver: 'Teal', file: 'opponent-teal.webp' },
  { driver: 'Silver', file: 'opponent-silver.webp' },
  { driver: 'Orange', file: 'opponent-orange.webp' },
  { driver: 'Guest (you)', file: 'player-car.webp' },
]
const standings = (page: Page) => page.getByRole('region', { name: 'Standings' })
const cards = (page: Page) => standings(page).getByRole('listitem')
const carCard = (page: Page, driver: string) => cards(page).filter({ hasText: driver })
const resultScreen = (page: Page) => page.getByRole('region', { name: 'Race Complete' })
const network = { host: '127.0.0.1', port: 0, strictPort: true }
const fixture = {
  envFile: false,
  logLevel: 'error' as const,
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://turborace-fixture.invalid'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_test_fixture'),
  },
}

function watchImageResponses(page: Page) {
  const responses = new Map<string, Response>()
  page.on('response', response => {
    if (response.request().resourceType() === 'image') responses.set(response.url(), response)
  })
  return responses
}

async function expectCarImages(page: Page, base: URL, responses: Map<string, Response>) {
  await expect(cards(page)).toHaveCount(cars.length)
  for (const { driver, file } of cars) {
    const url = new URL(`assets/${file}`, base).href
    const image = carCard(page, driver).locator('img')
    await expect(image).toBeVisible()
    await expect.poll(() => responses.get(url)?.status()).toBe(200)
    expect(await responses.get(url)?.headerValue('content-type')).toMatch(/^image\/webp\b/)
    expect(await image.evaluate(async (img: HTMLImageElement) => {
      await img.decode()
      return { src: img.currentSrc, fit: getComputedStyle(img).objectFit }
    })).toEqual({ src: url, fit: 'contain' })
  }
}

async function showDevResult(page: Page, base: URL) {
  await mockSupabase(page)
  await page.goto(base.href)
  await expect(page.getByRole('button', { name: 'Start race' })).toBeVisible()
  await page.evaluate(async (storePath) => {
    // Seed a completed race to isolate local-server coverage from driving time.
    const { useGameStore } = await import(storePath) as typeof import('../../src/gameStore')
    useGameStore.setState({
      phase: 'finished',
      finishTimeMs: 42_000,
      standings: [3, 2, 1, 0].map(racer => ({ racer, finished: true })),
    })
  }, '/src/gameStore.ts')
  await expect(resultScreen(page)).toBeVisible()
}

test.describe('race result images in Vite development', () => {
  let dev: ViteDevServer
  let port: string

  test.beforeAll(async () => {
    dev = await createServer({ ...fixture, base: '/', server: network })
    await dev.listen()
    port = new URL(dev.resolvedUrls!.local[0]).port
  })

  test.afterAll(async () => {
    await dev?.close()
  })

  for (const host of ['localhost', '127.0.0.1']) {
    test(`all four cars load on ${host}`, async ({ page }) => {
      const base = new URL(`http://${host}:${port}/`)
      const responses = watchImageResponses(page)
      await showDevResult(page, base)
      await expectCarImages(page, base, responses)
    })
  }

  test('missing and undecodable result images show a fallback in their own cards', async ({ page }) => {
    await page.route(/\/assets\/opponent-(teal|silver)\.webp$/, async route => {
      if (route.request().resourceType() !== 'image') return route.continue()
      if (route.request().url().endsWith('opponent-teal.webp')) {
        return route.fulfill({ status: 404 })
      }
      await route.fulfill({ status: 200, contentType: 'image/webp', body: 'invalid WebP' })
    })
    await showDevResult(page, new URL(`http://127.0.0.1:${port}/`))
    for (const driver of ['Teal', 'Silver']) {
      const card = carCard(page, driver)
      await expect(card.getByText('Car image unavailable')).toBeVisible()
      await expect(card.locator('img')).toHaveCount(0)
    }
    await expect(standings(page).locator('img')).toHaveCount(2)
    await standings(page).locator('img').evaluateAll(images =>
      Promise.all(images.map(image => (image as HTMLImageElement).decode())))
  })
})

test.describe('race result images in the GitHub Pages build', () => {
  let outDir: string
  let server: PreviewServer
  const basePath = '/turborace/'

  test.beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'turborace-pages-images-'))
    const config = { ...fixture, base: basePath, build: { outDir } }
    await build(config)
    server = await preview({ ...config, preview: network })
  })

  test.afterAll(async () => {
    await server?.close()
    if (outDir) await rm(outDir, { recursive: true, force: true })
  })

  test('a completed Chromium race displays all four cars on desktop and mobile', async ({ page }, testInfo) => {
    const base = new URL(server.resolvedUrls!.local[0])
    expect(base.pathname).toBe(basePath)
    const responses = watchImageResponses(page)
    const api = await mockSupabase(page)
    await page.goto(base.href)
    await page.getByRole('button', { name: 'Start race' }).click()
    await page.getByText('The other drivers have finished. Keep driving to finish.').waitFor({ timeout: 70_000 })
    await page.keyboard.down('ArrowUp')
    await expect(page.getByRole('heading', { name: 'Race Complete' })).toBeFocused({ timeout: 60_000 })
    await page.keyboard.up('ArrowUp')
    await expectCarImages(page, base, responses)
    await expect(cards(page).locator('.race-screen__place')).toHaveText(['1st', '2nd', '3rd', '4th'])
    await expect(cards(page).locator('.race-screen__crossing')).toHaveText(['Finished', 'Finished', 'Finished', 'Finished'])
    const winner = await cards(page).first().locator('.race-screen__driver').innerText()
    await expect(page.getByText(`Winner ${winner}`, { exact: true })).toBeVisible()
    await expect(cards(page).last()).toContainText('Guest (you)')
    expect(api.saveAttempts).toHaveLength(0)

    for (const { label, width, height, columns } of [
      { label: 'desktop', width: 1280, height: 900, columns: 4 },
      { label: 'mobile', width: 390, height: 844, columns: 2 },
      { label: 'narrow-mobile', width: 320, height: 640, columns: 2 },
    ]) {
      await page.setViewportSize({ width, height })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const positions = await cards(page).evaluateAll(items => items.map(card => card.getBoundingClientRect().top))
      expect(positions.filter(top => top === positions[0])).toHaveLength(columns)
      const { violations } = await new AxeBuilder({ page }).include('.race-screen--finished')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(violations).toEqual([])
      const path = testInfo.outputPath(`race-complete-${label}.png`)
      await resultScreen(page).screenshot({ path, animations: 'disabled' })
      await testInfo.attach(`Race Complete on ${label}`, { path, contentType: 'image/png' })
    }
  })
})
