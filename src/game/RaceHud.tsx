import { useGameStore } from '../gameStore'
import { CHECKPOINTS } from './race'

export const PLACES = ['1st', '2nd', '3rd', '4th']

export function formatTime(ms: number) {
  const tenths = Math.floor(ms / 100)
  const minutes = String(Math.floor(tenths / 600)).padStart(2, '0')
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, '0')
  return `${minutes}:${seconds}.${tenths % 10}`
}

export function RaceHud() {
  const { speedKph, offRoad, raceMs, lapMs } = useGameStore((state) => state.telemetry)
  const { laps, checkpoints } = useGameStore((state) => state.progress)
  const standings = useGameStore((state) => state.standings)
  const collision = useGameStore((state) => state.collision)
  const position = standings.findIndex(({ racer }) => racer === 0)
  const finished = standings[position].finished
  const checkpointCount = finished ? CHECKPOINTS.length : checkpoints

  return (
    <dl className="race-hud" aria-label="Race HUD">
      <div className="race-hud__speed">
        <dt>Speed</dt>
        <dd>{speedKph} <span>km/h</span></dd>
        {(collision || offRoad) && (
          <dd className="race-hud__notice" role="status">{collision ? 'Car contact' : 'Off road'}</dd>
        )}
      </div>
      <div>
        <dt>Position</dt>
        <dd>{PLACES[position]} <span>/ {standings.length}</span></dd>
      </div>
      <div>
        <dt>Lap</dt>
        <dd>{finished ? 'Finished' : laps + 1}</dd>
        <dd className="race-hud__checkpoints" aria-live="polite">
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
  )
}
