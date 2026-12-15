import type { Ref } from 'react'
import { useGameStore, type RacePhase } from '../gameStore'
import { RACER_NAMES } from './race'
import { formatTime, PLACES } from './RaceHud'

interface RaceScreenProps {
  phase: Exclude<RacePhase, 'running'>
  actionRef: Ref<HTMLButtonElement>
}

export function RaceScreen({ phase, actionRef }: RaceScreenProps) {
  const raceMs = useGameStore((state) => state.telemetry.raceMs)
  const standings = useGameStore((state) => state.standings)
  const restartRace = useGameStore((state) => state.restartRace)
  const setPhase = useGameStore((state) => state.setPhase)
  const position = standings.findIndex(({ racer }) => racer === 0)
  const title = { menu: 'Race the pass', paused: 'Race paused', finished: 'Race results' }[phase]

  return (
    <section className={`race-screen race-screen--${phase}`} aria-labelledby="race-screen-title">
      <header className="race-screen__intro">
        <h2 id="race-screen-title">{title}</h2>
        {phase === 'menu' && <p>1 lap · {RACER_NAMES.length} drivers</p>}
        {phase === 'paused' && <p>Lap 1 · Race time {formatTime(raceMs)}</p>}
        {phase === 'finished' && (
          <p>Finished {PLACES[position]} of {standings.length} · Race time {formatTime(raceMs)}</p>
        )}
      </header>
      <img className="race-screen__art" src={`${import.meta.env.BASE_URL}assets/race-menu.png`}
        alt="" width="1536" height="864" />
      {phase === 'finished' && (
        <section className="race-screen__standings" aria-label="Race standings">
          <h3>Standings</h3>
          <ol aria-live="polite">
            {standings.map(({ racer, finished }) => (
              <li key={racer} className={racer === 0 ? 'race-screen__you' : undefined}>
                <span>{RACER_NAMES[racer]}</span>
                <span>{finished ? 'Finished' : 'Racing'}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="race-screen__actions">
        <button ref={actionRef} className="race-button race-button--primary" type="button"
          onClick={() => phase === 'paused' ? setPhase('running') : restartRace('running')}>
          {{ menu: 'Start race', paused: 'Resume', finished: 'Play again' }[phase]}
        </button>
        {phase === 'paused' && (
          <button className="race-button" type="button" onClick={() => restartRace('running')}>Restart race</button>
        )}
        {phase !== 'menu' && (
          <button className="race-button" type="button" onClick={() => restartRace()}>Main menu</button>
        )}
      </div>
    </section>
  )
}
