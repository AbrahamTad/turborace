export interface CompletedRace {
  id: string
  userId: string
  timeMs: number
  laps: number
}

const key = 'turborace:pending-results:'
const pending = new Map<string, CompletedRace>()

export function queueRaceResult(race: CompletedRace) {
  pending.set(race.id, race)
  try {
    sessionStorage.setItem(key + race.id, JSON.stringify(race))
  } catch {
    // Keep the result in memory when the browser blocks storage.
  }
}

export function pendingRaceResults(userId: string) {
  try {
    for (let index = 0; index < sessionStorage.length; index++) {
      const storageKey = sessionStorage.key(index)
      if (!storageKey?.startsWith(key)) continue
      const race: CompletedRace = JSON.parse(sessionStorage.getItem(storageKey)!)
      if (race?.userId === userId && storageKey === key + race.id) pending.set(race.id, race)
    }
  } catch {
    // Use the results kept in memory.
  }
  return [...pending.values()].filter(race => race.userId === userId)
}

export function clearPendingRaceResult(id: string) {
  pending.delete(id)
  try {
    sessionStorage.removeItem(key + id)
  } catch {
    // The database ignores results that are already saved.
  }
}
