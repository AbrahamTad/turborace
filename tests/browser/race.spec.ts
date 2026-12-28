import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mockSupabase } from './supabase-fixture'

const startRace = (page: Page) => page.getByRole('button', { name: 'Start race' })
const gas = (page: Page) => page.getByRole('button', { name: 'Gas (accelerate)' })
const brake = (page: Page) => page.getByRole('button', { name: 'Brake', exact: true })
const speed = (page: Page) => page.locator('.race-hud__speed dd').first()
const speedNumber = async (page: Page) => Number.parseInt(await speed(page).innerText(), 10)

async function checkAccessibility(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])
}

test('complete a keyboard race, retry saving, and restart on a clean grid', async ({ page }) => {
  const api = await mockSupabase(page, true)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('./')
  const canvas = page.locator('.game__mount canvas')
  await expect(startRace(page)).toBeVisible()
  await expect(canvas).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(startRace(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
  await expect(canvas).toHaveCount(1)

  await page.keyboard.down('ArrowUp')
  await expect.poll(() => speedNumber(page)).toBeGreaterThan(35)
  await page.keyboard.down('ArrowLeft')
  await page.waitForTimeout(140)
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(140)
  await page.keyboard.up('ArrowRight')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('ArrowDown')
  await expect(speed(page)).toHaveText('0 km/h')
  await page.keyboard.up('ArrowDown')

  await page.keyboard.press('Escape')
  const resume = page.getByRole('button', { name: 'Resume' })
  await expect(resume).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
  await page.keyboard.down('ArrowUp')
  for (const checkpoint of [1, 2, 3]) {
    await expect(page.getByText(`Checkpoints ${checkpoint} of 3`, { exact: true }))
      .toBeAttached({ timeout: 45_000 })
  }
  const finish = page.getByRole('heading', { name: /Race Complete|Victory!/ })
  await expect(finish).toBeFocused({ timeout: 45_000 })
  await page.keyboard.up('ArrowUp')
  await expect(page.getByRole('region', { name: 'Standings' }).getByRole('listitem')).toHaveCount(4)
  await expect(page.getByText('Some race results could not be saved.')).toBeVisible()
  expect(api.saved.size).toBe(0)
  await page.getByRole('button', { name: 'Retry saving' }).click()
  await expect(page.getByText('Race results saved.')).toBeFocused()
  expect(api.saveAttempts).toHaveLength(2)
  expect(api.saveAttempts[1]).toEqual(api.saveAttempts[0])
  expect(api.saveAttempts[0]).toMatchObject({ completed_laps: 1, finishing_time_ms: expect.any(Number) })
  expect(api.saved.size).toBe(1)
  await expect(page.getByRole('heading', { name: 'Recent results' })).toBeVisible()

  await page.getByRole('button', { name: 'Play again' }).click()
  await expect(speed(page)).toHaveText('0 km/h')
  await expect(page.getByText('Checkpoints 0 of 3')).toBeAttached()
  // Replay resets the clock and starts it immediately, even before throttle.
  await expect(page.locator('.race-hud__clock dd').first()).toHaveText(/^00:0[01]\.\d$/)
  await expect(canvas).toHaveCount(1)
  expect(errors).toEqual([])
})

test('save, reload and reset profile and settings in the account UI', async ({ page }) => {
  await mockSupabase(page, true)
  await page.goto('./')
  const account = page.locator('.account-menu__trigger')
  const dialog = page.getByRole('dialog')
  const open = async (entry: string) => {
    await account.click()
    await page.getByRole('button', { name: entry }).click()
  }

  await expect(account).toContainText('Fixture driver')
  await open('My Profile')
  const displayName = dialog.getByRole('textbox', { name: 'Display name' })
  await displayName.fill('x'.repeat(41))
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(displayName).toBeFocused()
  await expect(displayName).toHaveAttribute('aria-invalid', 'true')
  await displayName.fill('  Test racer  ')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Profile saved.')
  await page.keyboard.press('Escape')
  await expect(account).toBeFocused()
  await expect(account).toContainText('Test racer')

  await open('Settings')
  const sound = dialog.getByRole('checkbox', { name: 'Game sound' })
  const controls = dialog.getByLabel('Preferred controls')
  await sound.uncheck()
  await controls.selectOption('touch')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Settings saved.')

  await page.reload()
  await expect(account).toContainText('Test racer')
  await open('Settings')
  await expect(sound).not.toBeChecked()
  await expect(controls).toHaveValue('touch')
  await dialog.getByRole('button', { name: 'Reset to defaults' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Default settings restored.')
  await expect(sound).toBeChecked()
  await expect(controls).toHaveValue('keyboard')
  await page.keyboard.press('Escape')
  await open('My Profile')
  await dialog.getByRole('button', { name: 'Clear display name' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Display name cleared.')
  await expect(displayName).toHaveValue('')
})

test('mouse gas, steering and brakes work while held and release on pointer up', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('./')
  await startRace(page).click()
  await gas(page).hover()
  await page.mouse.down()
  await expect(gas(page)).toHaveAttribute('data-held', 'true')
  await expect.poll(() => speedNumber(page)).toBeGreaterThan(35)
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await expect(gas(page)).toHaveAttribute('data-held', 'false')

  const steer = page.getByRole('button', { name: 'Steer left', exact: true })
  await steer.hover()
  await page.mouse.down()
  await expect(steer).toHaveAttribute('data-held', 'true')
  await page.mouse.up()
  await expect(steer).toHaveAttribute('data-held', 'false')

  await brake(page).hover()
  await page.mouse.down()
  await expect(speed(page)).toHaveText('0 km/h')
  await page.mouse.up()
  await expect(brake(page)).toHaveAttribute('data-held', 'false')
})

test.describe('mobile Chromium', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('multi-touch input, portrait and landscape reflow, and accessible menu and HUD', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('./')
    await expect(startRace(page)).toBeVisible()
    await checkAccessibility(page)
    await startRace(page).tap()
    await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
    const steer = page.getByRole('button', { name: 'Steer right', exact: true })
    const point = async (locator: ReturnType<typeof gas>, id: number) => {
      await locator.scrollIntoViewIfNeeded()
      const box = (await locator.boundingBox())!
      return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id }
    }
    const cdp = await page.context().newCDPSession(page)
    const gasPoint = await point(gas(page), 1)
    const steerPoint = await point(steer, 2)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gasPoint] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gasPoint, steerPoint] })
    await expect(gas(page)).toHaveAttribute('data-held', 'true')
    await expect(steer).toHaveAttribute('data-held', 'true')
    await expect.poll(() => speedNumber(page)).toBeGreaterThan(25)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(gas(page)).toHaveAttribute('data-held', 'false')
    await expect(steer).toHaveAttribute('data-held', 'false')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await point(brake(page), 3)] })
    await expect(speed(page)).toHaveText('0 km/h')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(brake(page)).toHaveAttribute('data-held', 'false')

    for (const viewport of [{ width: 320, height: 640 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport)
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
      for (const control of [gas(page), brake(page), steer]) {
        await expect(control).toBeInViewport()
        const bounds = (await control.boundingBox())!
        expect(bounds.width).toBeGreaterThanOrEqual(24)
        expect(bounds.height).toBeGreaterThanOrEqual(24)
      }
    }
    await checkAccessibility(page)
  })
})

test('defers race assets and keeps keyboard focus on recovery when the engine fails to load', async ({ page }) => {
  await mockSupabase(page)
  const engineRequests: string[] = []
  await page.route('**/assets/createGame-*.js', route => {
    engineRequests.push(route.request().url())
    return route.abort()
  })
  await page.goto('./')
  await expect(page.getByText('No race times have been saved yet.')).toBeVisible()
  expect(engineRequests).toEqual([])
  await startRace(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Could not load the track. Reload the page to try again.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reload game' })).toBeFocused()
  await expect(page.locator('.game__mount canvas')).toHaveCount(0)
  expect(engineRequests).toHaveLength(1)

  await page.unroute('**/assets/createGame-*.js')
  await page.keyboard.press('Enter')
  await expect(startRace(page)).toBeVisible()
  await startRace(page).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused()
})

test('admin has a noindex entry and denies access after a player logs in', async ({ page }) => {
  await mockSupabase(page)
  const response = await page.goto('./admin/')
  expect(await response?.text()).toContain('<meta name="robots" content="noindex"')
  await expect(page.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible()
  await page.getByRole('button', { name: 'Log In' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Email')).toBeFocused()
  await dialog.getByLabel('Email').fill('driver@example.test')
  await dialog.getByLabel('Password').fill('fixture-password')
  await dialog.getByRole('button', { name: 'Log In' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('This account does not have Admin access.')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(0)

  const account = page.getByRole('button', { name: /Fixture driver.*account options/ })
  await account.click()
  await page.getByRole('button', { name: 'Log Out' }).click()
  await expect(page.getByRole('button', { name: 'Account options' })).toBeFocused()
  await expect(page.getByText('Sign in with an Admin or Owner account.')).toBeVisible()
})
