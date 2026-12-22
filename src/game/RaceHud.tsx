import { useGameStore } from '../gameStore'
import { CHECKPOINTS } from './race'

export const PLACES = ['1st', '2nd', '3rd', '4th']

export function formatTime(ms: number, precision: 1 | 3 = 1) {
  const totalMs = Math.floor(ms)
  const minutes = String(Math.floor(totalMs / 60_000)).padStart(2, '0')
  const seconds = String(Math.floor(totalMs / 1_000) % 60).padStart(2, '0')
  const fraction = String(totalMs % 1_000).padStart(3, '0').slice(0, precision)
  return `${minutes}:${seconds}.${fraction}`
}

export function RaceHud() {
  const { speedKph, offRoad, raceMs, lapMs } = useGameStore((state) => state.telemetry)
  const { laps, checkpoints } = useGameStore((state) => state.progress)
  const standings = useGameStore((state) => state.standings)
  const collision = useGameStore((state) => state.collision)
  const position = standings.findIndex(({ racer }) => racer === 0)
  const finished = standings[position].finished
  const checkpointCount = finished ? CHECKPOINTS.length : checkpoints
  const notice = collision ? 'Crash!' : offRoad ? 'Off road' : ''

  return (
    <>
      <dl className="race-hud" aria-label="Race telemetry">
        <div className="race-hud__speed">
          <dt>Speed</dt>
          <dd>{speedKph} <span>km/h</span></dd>
          {notice && <dd className="race-hud__notice" aria-hidden="true">{notice}</dd>}
        </div>
        <div>
          <dt>Position</dt>
          <dd>{PLACES[position]} <span>of {standings.length}</span></dd>
        </div>
        <div>
          <dt>Lap</dt>
          <dd>{finished ? 'Finished' : laps + 1}</dd>
          <dd className="race-hud__checkpoints" aria-live="polite" aria-atomic="true">
            <span aria-hidden="true">CP {checkpointCount}/{CHECKPOINTS.length}</span>
            <span className="sr-only">Checkpoints {checkpointCount} of {CHECKPOINTS.length}</span>
          </dd>
        </div>
        <div className="race-hud__clock">
          <dt>Race time</dt>
          <dd>{formatTime(raceMs)}</dd>
        </div>
        <div className="race-hud__clock">
          <dt>Lap time</dt>
          <dd>{formatTime(lapMs)}</dd>
        </div>
      </dl>
      <p className="sr-only" role="status">{notice}</p>
    </>
  )
}
