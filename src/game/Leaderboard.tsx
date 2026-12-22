import { useEffect, useState } from 'react'
import { supabase } from '../auth/supabase'
import { useGameStore } from '../gameStore'
import { OPPONENTS } from './race'
import { formatTime } from './RaceHud'

interface RankedTime {
  position: number
  display_name: string
  time_ms: number
}

interface PersonalTimes {
  best: number | undefined
  recent: { id: string; time_ms: number; created_at: string }[]
}

const raceDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function Leaderboard({ revision, playerName }: { revision: number; playerName?: string | null }) {
  const userId = useGameStore(state => state.session?.user.is_anonymous ? undefined : state.session?.user.id)
  const winner = useGameStore(state => state.phase === 'finished' ? state.standings[0] : undefined)
  const [ranked, setRanked] = useState<RankedTime[] | 'error'>()
  const [personal, setPersonal] = useState<{ userId: string; times: PersonalTimes | 'error' }>()
  const ownTimes = personal?.userId === userId ? personal?.times : undefined
  const winnerName = winner?.finished
    ? OPPONENTS[winner.racer - 1]?.name ?? (playerName?.trim() || (userId ? 'Player' : 'Guest'))
    : undefined

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    const request = new AbortController()

    async function loadRanked() {
      const { data, error } = await client.rpc('race_leaderboard').abortSignal(request.signal)
      if (!request.signal.aborted) setRanked(error ? 'error' : data)
    }

    async function loadPersonal(owner: string) {
      const [best, recent] = await Promise.all([
        client.from('race_results').select('time_ms').eq('user_id', owner)
          .order('time_ms').limit(1).abortSignal(request.signal),
        client.from('race_results').select('id, time_ms, created_at').eq('user_id', owner)
          .order('created_at', { ascending: false }).order('id', { ascending: false })
          .limit(5).abortSignal(request.signal),
      ])
      if (request.signal.aborted) return
      setPersonal({ userId: owner, times: best.error || recent.error
        ? 'error'
        : { best: best.data[0]?.time_ms, recent: recent.data } })
    }

    void loadRanked()
    if (userId) void loadPersonal(userId)
    return () => request.abort()
  }, [revision, userId, playerName])

  return (
    <section className="leaderboard" aria-labelledby="leaderboard-title">
      <header className="leaderboard__intro">
        <h2 id="leaderboard-title">Leaderboard</h2>
        {winnerName && <p><strong>{winnerName}</strong> won the latest race.</p>}
        <p>Top 10 drivers by personal best. For ties, the result saved first ranks higher.</p>
      </header>
      <div className="leaderboard__grid">
        <div className="leaderboard__panel">
          {!supabase ? <p>Leaderboard unavailable.</p> : ranked === 'error'
            ? <p role="status">Could not load the leaderboard.</p> : !ranked
              ? <p role="status">Loading leaderboard…</p> : ranked.length === 0
                ? <p>No race times have been saved yet.</p> : (
                  <table aria-label="Top drivers by personal best">
                    <thead><tr><th scope="col">Rank</th><th scope="col">Driver</th><th scope="col">Time</th></tr></thead>
                    <tbody>
                      {ranked.map(result => (
                        <tr key={result.position}>
                          <td>{result.position}</td><td>{result.display_name}</td><td>{formatTime(result.time_ms, 3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
        </div>
        <div className="leaderboard__panel">
          <h3>Personal best</h3>
          {!userId ? <p>Sign in before starting a race to save your times.</p> : ownTimes === 'error'
            ? <p role="status">Could not load your race results.</p> : !ownTimes
              ? <p role="status">Loading your race results…</p> : ownTimes.best === undefined
                ? <p>Finish a race to set your first time.</p> : (
                  <>
                    <p className="leaderboard__best">{formatTime(ownTimes.best, 3)}</p>
                    <h3>Recent results</h3>
                    <ul>
                      {ownTimes.recent.map(result => (
                        <li key={result.id}>
                          <time dateTime={result.created_at}>{raceDate.format(new Date(result.created_at))}</time>
                          <span>{formatTime(result.time_ms, 3)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
        </div>
      </div>
    </section>
  )
}
