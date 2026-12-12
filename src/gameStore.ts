import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { createOpponents, rankRacers, START, START_CLOCK, type RaceClock, type RaceStanding, type RaceState } from './game/race'

interface PlayerSettings {
  sound_enabled: boolean
  control_scheme: 'keyboard' | 'mouse' | 'touch'
}

type RaceProgress = Pick<RaceState, 'laps' | 'checkpoints'>
type RaceTelemetry = RaceClock & { speedKph: number; offRoad: boolean }
export type RacePhase = 'menu' | 'running' | 'paused' | 'finished'

interface GameStore {
  session: Session | null | undefined
  playerSettings: PlayerSettings | null
  progress: RaceProgress
  standings: RaceStanding[]
  telemetry: RaceTelemetry
  raceVersion: number
  phase: RacePhase
  collision: boolean
  setSession: (session: Session | null) => void
  setPlayerSettings: (userId: string, settings: PlayerSettings) => void
  setProgress: (progress: RaceProgress) => void
  setStandings: (standings: RaceStanding[]) => void
  setTelemetry: (telemetry: RaceTelemetry) => void
  setPhase: (phase: RacePhase) => void
  setCollision: (collision: boolean) => void
  restartRace: (phase?: 'menu' | 'running') => void
}

const startProgress = { laps: START.laps, checkpoints: START.checkpoints }
const startStandings = rankRacers([START, ...createOpponents()], [])
const startTelemetry = { ...START_CLOCK, speedKph: 0, offRoad: false }

// React uses selectors. Phaser reads the same store with getState().
export const useGameStore = create<GameStore>((set) => ({
  session: undefined,
  playerSettings: null,
  progress: startProgress,
  standings: startStandings,
  telemetry: startTelemetry,
  raceVersion: 0,
  phase: 'menu',
  collision: false,
  setSession: (session) => set((state) => {
    const previousUser = state.session?.user.id
    const nextUser = session?.user.id
    if (previousUser && previousUser !== nextUser) {
      // Clear the previous player's settings and tell Phaser to reset the car.
      return {
        session,
        playerSettings: null,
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
  restartRace: (phase = 'menu') => set((state) => ({
    progress: startProgress,
    standings: startStandings,
    telemetry: startTelemetry,
    phase,
    collision: false,
    raceVersion: state.raceVersion + 1,
  })),
}))
