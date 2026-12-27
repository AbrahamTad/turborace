import type { Page } from '@playwright/test'

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'driver@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  is_anonymous: false,
}

interface SavedRace {
  race_id: string
  expected_user_id: string
  completed_laps: number
  finishing_time_ms: number
}

export async function mockSupabase(
  page: Page, signedIn = false, options: { historicalBestMs?: number; failFirstSave?: boolean } = {},
) {
  let name: string | null = 'Fixture driver'
  let settings = { sound_enabled: true, control_scheme: 'keyboard' }
  const saveAttempts: SavedRace[] = []
  const saved = new Map<string, SavedRace>()
  const history = options.historicalBestMs === undefined ? [] : [{
    id: '00000000-0000-4000-8000-000000000099', time_ms: options.historicalBestMs, created_at: '2025-01-01T12:00:00Z',
  }]
  const results = () => [...history, ...[...saved.values()].map(result => ({
    id: result.race_id, time_ms: result.finishing_time_ms, created_at: '2026-01-01T12:00:00Z',
  }))]
  if (signedIn) {
    await page.addInitScript(player => {
      localStorage.setItem('sb-turborace-fixture-auth-token', JSON.stringify({
        user: player,
        access_token: 'fixture-access',
        refresh_token: 'fixture-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }))
    }, user)
  }

  await page.route('https://turborace-fixture.invalid/**', async route => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
      } })
    }

    const reply = (json: unknown, status = 200) =>
      route.fulfill({ json, status, headers: { 'access-control-allow-origin': '*' } })
    const body = request.method() === 'POST' ? request.postDataJSON() : undefined
    switch (pathname) {
      case '/auth/v1/token':
        if (body?.email !== user.email || body?.password !== 'fixture-password') {
          return reply({ message: 'Invalid login credentials' }, 400)
        }
        return reply({
          user,
          access_token: 'fixture-access',
          refresh_token: 'fixture-refresh',
          token_type: 'bearer',
          expires_in: 3600,
        })
      case '/auth/v1/logout':
        return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
      case '/rest/v1/rpc/current_account_role':
        return reply('player')
      case '/rest/v1/profiles':
        return reply([{ display_name: name }])
      case '/rest/v1/player_settings':
        return reply([settings])
      case '/rest/v1/rpc/save_player_profile':
        if (body.target_user_id !== user.id) return reply({}, 403)
        name = body.new_display_name
        return reply(name)
      case '/rest/v1/rpc/save_player_settings':
        if (body.target_user_id !== user.id) return reply({}, 403)
        settings = { sound_enabled: body.new_sound_enabled, control_scheme: body.new_control_scheme }
        return reply(settings)
      case '/rest/v1/rpc/save_race_result': {
        if (body.expected_user_id !== user.id) return reply({}, 403)
        saveAttempts.push(body)
        if (saveAttempts.length === 1 && options.failFirstSave !== false) return reply({ message: 'Fixture write failure' }, 503)
        saved.set(body.race_id, body)
        return reply(null)
      }
      case '/rest/v1/race_results': {
        if (searchParams.get('user_id') !== 'eq.' + user.id) return reply({}, 403)
        const rows = results()
        if (searchParams.get('order') === 'time_ms.asc') {
          return reply(rows.sort((a, b) => a.time_ms - b.time_ms).slice(0, 1))
        }
        return reply(rows.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5))
      }
      case '/rest/v1/rpc/race_leaderboard': {
        const [best] = results().sort((a, b) => a.time_ms - b.time_ms)
        return reply(best ? [{ position: 1, display_name: name, time_ms: best.time_ms }] : [])
      }
      default:
        return reply({ message: 'Unexpected fixture request' }, 404)
    }
  })
  return { saveAttempts, saved }
}
