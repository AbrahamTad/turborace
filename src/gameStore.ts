import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { START, type RaceState } from './game/race'

interface PlayerSettings {
  sound_enabled: boolean
  control_scheme: 'keyboard' | 'mouse' | 'touch'
}

type RaceProgress = Pick<RaceState, 'laps' | 'checkpoints'>

interface GameStore {
  session: Session | null | undefined
  playerSettings: PlayerSettings | null
  progress: RaceProgress
  raceVersion: number
  setSession: (session: Session | null) => void
  setPlayerSettings: (userId: string, settings: PlayerSettings) => void
  setProgress: (progress: RaceProgress) => void
  restartRace: () => void
}

const startProgress = { laps: START.laps, checkpoints: START.checkpoints }

// React uses selectors. Phaser reads the same store with getState().
export const useGameStore = create<GameStore>((set) => ({
  session: undefined,
  playerSettings: null,
  progress: startProgress,
  raceVersion: 0,
  setSession: (session) => set((state) => {
    const previousUser = state.session?.user.id
    const nextUser = session?.user.id
    if (previousUser && previousUser !== nextUser) {
      // Clear the previous player's settings and tell Phaser to reset the car.
      return {
        session,
        playerSettings: null,
        progress: startProgress,
        raceVersion: state.raceVersion + 1,
      }
    }
    return { session }
  }),
  setPlayerSettings: (userId, playerSettings) => set((state) =>
    state.session?.user.id === userId ? { playerSettings } : state
  ),
  setProgress: ({ laps, checkpoints }) => set({ progress: { laps, checkpoints } }),
  restartRace: () => set((state) => ({
    progress: startProgress,
    raceVersion: state.raceVersion + 1,
  })),
}))
