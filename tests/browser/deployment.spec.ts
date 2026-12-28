import { expect, test } from '@playwright/test'
import { mockSupabase } from './supabase-fixture'

test('a player cannot access Admin on the published path and can return to the game', async ({ page }) => {
  await mockSupabase(page, true)
  await page.goto('./admin/index.html')
  await expect(page.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible()
  await expect(page.getByText('This account does not have Admin access.')).toBeVisible()
  await page.getByRole('link', { name: 'TurboRace', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Start race' })).toBeVisible()
})

test('signup requests an email confirmation redirect to the game path', async ({ page, baseURL }) => {
  await mockSupabase(page)
  await page.route('https://turborace-fixture.invalid/auth/v1/signup?*', async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fulfill({
      json: { id: '00000000-0000-4000-8000-000000000001' },
      headers: { 'access-control-allow-origin': '*' },
    })
  })

  await page.goto('./')
  await page.getByRole('button', { name: 'Account options' }).click()
  await page.getByRole('button', { name: 'Create Account' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Email').fill('driver@example.test')
  await form.getByLabel('Password').fill('fixture-password')
  const signup = page.waitForRequest(request => request.method() === 'POST' &&
    new URL(request.url()).pathname === '/auth/v1/signup')
  await form.getByRole('button', { name: 'Create Account' }).click()
  expect(new URL((await signup).url()).searchParams.get('redirect_to')).toBe(baseURL)
})
