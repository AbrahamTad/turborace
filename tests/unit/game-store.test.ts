import type { Session } from '@supabase/supabase-js'
import { afterEach, expect, test } from 'vitest'
import { clearPendingRaceResult, pendingRaceResults } from '../../src/game/raceResultQueue'
import { defaultPlayerSettings, useGameStore } from '../../src/gameStore'

function session(id: string, anonymous = false): Session {
  return {
    access_token: 'fixture-access',
    refresh_token: 'fixture-refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id, is_anonymous: anonymous, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
  }
}

function crossFinish() {
  const store = useGameStore.getState()
  store.setProgress({ laps: 1, checkpoints: 0 })
  store.setStandings([1, 0, 3, 2].map(racer => ({ racer, finished: racer === 0 || racer === 1 })))
  store.setTelemetry({ raceMs: 21_123.6, lapMs: 21_123.6, speedKph: 205, offRoad: false })
  store.finishRace()
}

afterEach(() => {
  for (const race of pendingRaceResults('player-a')) clearPendingRaceResult(race.id)
  useGameStore.setState(useGameStore.getInitialState(), true)
})

test('only a valid finish queues one result for the registered driver, which survives a restart', () => {
  const actions = useGameStore.getState()
  actions.setSession(session('player-a'))
  actions.restartRace('running')
  const { raceEntry, raceVersion } = useGameStore.getState()
  actions.finishRace()
  expect(useGameStore.getState().phase).toBe('running')
  expect(pendingRaceResults('player-a')).toEqual([])

  crossFinish()
  actions.finishRace()
  const completed = { ...raceEntry, timeMs: 21124, laps: 1 }
  expect(useGameStore.getState()).toMatchObject({ phase: 'finished', completedRace: completed })
  expect(pendingRaceResults('player-a')).toEqual([completed])
  expect(pendingRaceResults('player-b')).toEqual([])

  actions.setCollision(true)
  actions.restartRace('running')
  const restarted = useGameStore.getState()
  expect(restarted).toMatchObject({
    phase: 'running', raceVersion: raceVersion + 1, completedRace: null, collision: false,
    progress: { laps: 0, checkpoints: 0 }, telemetry: { raceMs: 0, lapMs: 0, speedKph: 0 },
    standings: useGameStore.getInitialState().standings,
  })
  expect(restarted.raceEntry?.id).not.toBe(raceEntry?.id)
  expect(pendingRaceResults('player-a')).toEqual([completed])
})

test('an anonymous driver can finish without producing a saved result', () => {
  const actions = useGameStore.getState()
  actions.setSession(session('player-a', true))
  actions.restartRace('running')
  crossFinish()
  expect(useGameStore.getState()).toMatchObject({ phase: 'finished', completedRace: null })
  expect(pendingRaceResults('player-a')).toEqual([])
})

test('switching accounts resets race and account state and ignores stale writes', () => {
  const actions = useGameStore.getState()
  actions.setSession(session('player-a'))
  actions.setAccountData('player-a', {
    profileName: 'First driver', playerSettings: { sound_enabled: false, control_scheme: 'touch' },
  })
  actions.restartRace('running')
  actions.setSession(session('player-b'))
  expect(useGameStore.getState()).toMatchObject({
    phase: 'menu', raceEntry: null, profileName: null, playerSettings: null, accountDataStatus: 'loading',
  })
  actions.setAccountData('player-b', { profileName: 'Second driver', playerSettings: defaultPlayerSettings })
  actions.setAccountData('player-a', 'error')
  actions.setProfileName('player-a', 'Stale name')
  actions.setPlayerSettings('player-a', { sound_enabled: false, control_scheme: 'mouse' })
  expect(useGameStore.getState()).toMatchObject({
    profileName: 'Second driver', playerSettings: defaultPlayerSettings, accountDataStatus: 'ready',
  })
})
