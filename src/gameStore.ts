import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { queueRaceResult, type CompletedRace } from './game/raceResultQueue'
import { createOpponents, rankRacers, START, START_CLOCK, type RaceClock, type RaceStanding, type RaceState } from './game/race'

export interface PlayerSettings {
  sound_enabled: boolean
  control_scheme: 'keyboard' | 'mouse' | 'touch'
}

export const defaultPlayerSettings: PlayerSettings = { sound_enabled: true, control_scheme: 'keyboard' }

interface AccountData {
  profileName: string | null
  playerSettings: PlayerSettings
}

type AccountDataStatus = 'loading' | 'ready' | 'error'

type RaceProgress = Pick<RaceState, 'laps' | 'checkpoints'>
type RaceTelemetry = RaceClock & { speedKph: number; offRoad: boolean }
export type RacePhase = 'menu' | 'running' | 'paused' | 'finished'

interface GameStore {
  session: Session | null | undefined
  profileName: string | null
  playerSettings: PlayerSettings | null
  accountDataStatus: AccountDataStatus
  progress: RaceProgress
  standings: RaceStanding[]
  telemetry: RaceTelemetry
  raceVersion: number
  raceEntry: Pick<CompletedRace, 'id' | 'userId'> | null
  completedRace: CompletedRace | null
  finishTimeMs: number | null
  phase: RacePhase
  collision: boolean
  setSession: (session: Session | null) => void
  setAccountData: (userId: string, data: AccountData | 'loading' | 'error') => void
  setProfileName: (userId: string, profileName: string | null) => void
  setPlayerSettings: (userId: string, settings: PlayerSettings) => void
  setProgress: (progress: RaceProgress) => void
  setStandings: (standings: RaceStanding[]) => void
  setTelemetry: (telemetry: RaceTelemetry) => void
  setPhase: (phase: RacePhase) => void
  setCollision: (collision: boolean) => void
  recordPlayerFinish: (finishTimeMs: number) => void
  finishRace: () => void
  restartRace: (phase?: 'menu' | 'running') => void
}

const startProgress = { laps: START.laps, checkpoints: START.checkpoints }
const startStandings = rankRacers([START, ...createOpponents()], [])
const startTelemetry = { ...START_CLOCK, speedKph: 0, offRoad: false }

// React uses selectors. Phaser reads the same store with getState().
export const useGameStore = create<GameStore>((set) => ({
  session: undefined,
  profileName: null,
  playerSettings: null,
  accountDataStatus: 'loading',
  progress: startProgress,
  standings: startStandings,
  telemetry: startTelemetry,
  raceVersion: 0,
  raceEntry: null,
  completedRace: null,
  finishTimeMs: null,
  phase: 'menu',
  collision: false,
  setSession: (session) => set((state) => {
    const previousUser = state.session?.user.id
    const nextUser = session?.user.id
    if (previousUser && previousUser !== nextUser) {
      // Clear the previous player's settings and tell Phaser to reset the car.
      return {
        session,
        profileName: null,
        playerSettings: null,
        accountDataStatus: 'loading',
        raceEntry: null,
        completedRace: null,
        finishTimeMs: null,
        progress: startProgress,
        standings: startStandings,
        telemetry: startTelemetry,
        phase: 'menu',
        collision: false,
        raceVersion: state.raceVersion + 1,
      }
    }
    return { session }
  }),
  setAccountData: (userId, data) => set((state) => {
    if (state.session?.user.id !== userId) return state
    return typeof data === 'string' ? { accountDataStatus: data } : { ...data, accountDataStatus: 'ready' }
  }),
  setProfileName: (userId, profileName) => set((state) =>
    state.session?.user.id === userId ? { profileName } : state
  ),
  setPlayerSettings: (userId, playerSettings) => set((state) =>
    state.session?.user.id === userId ? { playerSettings } : state
  ),
  setProgress: ({ laps, checkpoints }) => set({ progress: { laps, checkpoints } }),
  setStandings: (standings) => set((state) => {
    // Let React skip frames where the order and finish status stay the same.
    const unchanged = state.standings.every((entry, index) =>
      entry.racer === standings[index].racer && entry.finished === standings[index].finished
    )
    return unchanged ? state : { standings }
  }),
  setTelemetry: (telemetry) => set((state) => {
    const previous = state.telemetry
    const unchanged = previous.speedKph === telemetry.speedKph && previous.offRoad === telemetry.offRoad
      && previous.raceMs === telemetry.raceMs && previous.lapMs === telemetry.lapMs
    return unchanged ? state : { telemetry }
  }),
  setPhase: (phase) => set({ phase }),
  setCollision: (collision) => set({ collision }),
  recordPlayerFinish: (finishTimeMs) => set((state) => {
    const { phase, progress, standings, raceEntry } = state
    if (phase !== 'running' || state.finishTimeMs !== null || progress.laps !== 1
      || !standings.some(({ racer, finished }) => racer === 0 && finished)) return state

    const completedRace = raceEntry
      ? { ...raceEntry, timeMs: Math.round(finishTimeMs), laps: progress.laps }
      : null
    if (completedRace) queueRaceResult(completedRace)
    return { completedRace, finishTimeMs }
  }),
  finishRace: () => set((state) => {
    const playerFinished = state.standings.some(({ racer, finished }) => racer === 0 && finished)
    if (state.phase !== 'running' || playerFinished !== (state.finishTimeMs !== null)) return state
    return { phase: 'finished' }
  }),
  restartRace: (phase = 'menu') => set((state) => ({
    progress: startProgress,
    standings: startStandings,
    telemetry: startTelemetry,
    phase,
    raceEntry: phase === 'running' && state.session && !state.session.user.is_anonymous
      ? { id: crypto.randomUUID(), userId: state.session.user.id }
      : null,
    completedRace: null,
    finishTimeMs: null,
    collision: false,
    raceVersion: state.raceVersion + 1,
  })),
}))
