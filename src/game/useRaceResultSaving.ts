import { useEffect, useState } from 'react'
import { useSupabase } from '../auth/supabase'
import { useGameStore } from '../gameStore'
import { clearPendingRaceResult, pendingRaceResults } from './raceResultQueue'

type SaveStatus = 'saving' | 'saved' | 'failed'

export function useRaceResultSaving() {
  const supabase = useSupabase()
  const race = useGameStore(state => state.completedRace)
  const userId = useGameStore(state => state.session?.user.id)
  const [attempt, setAttempt] = useState(0)
  const [revision, setRevision] = useState(0)
  const [save, setSave] = useState<{ userId: string; raceId?: string; status: SaveStatus }>()

  useEffect(() => {
    if (!userId || !supabase) return
    const client = supabase
    const queued = pendingRaceResults(userId)
    if (!queued.length) return
    const raceId = race?.id
    let current = true
    setSave({ userId, raceId, status: 'saving' })

    void Promise.allSettled(queued.map(async result => {
      const { error } = await client.rpc('save_race_result', {
        race_id: result.id, expected_user_id: result.userId,
        finishing_time_ms: result.timeMs, completed_laps: result.laps,
      })
      if (error) throw error
      clearPendingRaceResult(result.id)
    })).then(results => {
      if (!current) return
      if (results.some(result => result.status === 'fulfilled')) setRevision(value => value + 1)
      setSave({ userId, raceId, status: results.some(result => result.status === 'rejected') ? 'failed' : 'saved' })
    })

    return () => { current = false }
  }, [supabase, attempt, race, userId])

  const status = save && save.userId === userId && save.raceId === race?.id
    ? save.status
    : race ? 'saving' : undefined

  return { status, revision, retry: () => setAttempt(value => value + 1) }
}
