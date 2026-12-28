import { useRef, useState, type Ref } from 'react'
import { useGameStore, type RacePhase } from '../gameStore'
import { OPPONENTS, PLAYER_CAR_FILE } from './race'
import { assets } from './raceAssets'
import { formatTime, PLACES } from './RaceHud'

interface RaceScreenProps {
  phase: Exclude<RacePhase, 'running'>
  actionRef: Ref<HTMLButtonElement>
  resultRef: Ref<HTMLHeadingElement>
  playerName?: string | null
  saveStatus?: 'saving' | 'saved' | 'failed'
  onRetry: () => void
  onStart?: () => void
  starting?: boolean
  bootFailed?: boolean
}

const artSources = [480, 768, 864, 1152, 1536].map(width => `${assets}race-menu-${width}.webp ${width}w`).join(', ')
// Keep the menu sizes in sync with the image preload in index.html.
const artSizes = {
  menu: '(max-width: 700px) and (orientation: portrait) calc(119vw - 28px), (max-width: 512px) calc(119vw - 28px), (max-width: 1120px) 94vw, 1056px',
  paused: '(max-width: 700px) and (orientation: portrait) calc(119vw - 28px), (max-width: 512px) calc(119vw - 28px), (max-width: 1120px) 55vw, 606px',
  finished: '(max-width: 460px) 427px, (max-width: 960px) 86vw, 864px',
}
const saveMessages = {
  saving: 'Saving race results…',
  saved: 'Race results saved.',
  failed: 'Some race results could not be saved.',
}

interface ResultCarProps {
  file: string
  width: number
  height: number
}

function ResultCar({ file, width, height }: ResultCarProps) {
  const [unavailable, setUnavailable] = useState(false)

  return unavailable
    ? <span className="race-screen__car race-screen__car--unavailable" aria-hidden="true">Car image unavailable</span>
    : <img className="race-screen__car" src={assets + file} alt="" loading="lazy"
        width={width} height={height} onError={() => setUnavailable(true)} />
}

export function RaceScreen({ phase, actionRef, resultRef, playerName, saveStatus, onRetry, onStart, starting, bootFailed }: RaceScreenProps) {
  const saveMessage = useRef<HTMLParagraphElement>(null)
  const raceMs = useGameStore(state => state.telemetry.raceMs)
  const finishTimeMs = useGameStore(state => state.finishTimeMs)
  const standings = useGameStore(state => state.standings)
  const restartRace = useGameStore(state => state.restartRace)
  const setPhase = useGameStore(state => state.setPhase)
  const session = useGameStore(state => state.session)
  const position = standings.findIndex(({ racer }) => racer === 0)
  const finished = phase === 'finished'
  const dnf = finished && finishTimeMs === null
  const resultTitle = dnf ? 'Did Not Finish (DNF)' : position === 0 ? 'Victory!' : 'Race Complete'
  const title = { menu: 'Race the pass', paused: 'Race paused', finished: resultTitle }[phase]
  const driver = playerName?.trim() || (session && !session.user.is_anonymous ? 'Player' : 'Guest')

  const winner = standings[0].finished ? OPPONENTS[standings[0].racer - 1]?.name ?? driver : undefined
  const menuAction = starting ? 'Loading game…' : bootFailed ? 'Reload game' : 'Start race'
  const resultSaveStatus = dnf ? undefined : saveStatus

  return (
    <section className={`race-screen race-screen--${phase}`} aria-labelledby="race-screen-title">
      <header className="race-screen__intro">
        <h2 id="race-screen-title" ref={finished ? resultRef : undefined} tabIndex={finished ? -1 : undefined}>{title}</h2>
        {phase === 'menu' && <p>1 lap · {OPPONENTS.length + 1} drivers</p>}
        {phase === 'paused' && <p>Lap 1 · Race time {formatTime(raceMs)}</p>}
        {finished && winner && <p>Winner <strong>{winner}</strong></p>}
        {finished && (
          <dl className="race-screen__stats">
            <div><dt>Finish position</dt><dd>{dnf ? 'DNF' : <>{PLACES[position]} <small>of {standings.length}</small></>}</dd></div>
            <div><dt>{dnf ? 'Race time' : 'Finish time'}</dt><dd>{formatTime(Math.round(finishTimeMs ?? raceMs), 3)}</dd></div>
          </dl>
        )}
      </header>
      <img className="race-screen__art" src={`${assets}race-menu-1152.webp`} srcSet={artSources} sizes={artSizes[phase]}
        alt={phase === 'menu' ? 'Four race cars on a winding mountain pass' : ''}
        width="1536" height="864" fetchPriority={phase === 'menu' ? 'high' : undefined}
        loading={phase === 'menu' ? 'eager' : 'lazy'} decoding="async" />
      {finished && (
        <section className="race-screen__standings" aria-labelledby="race-standings-title">
          <h3 id="race-standings-title">Standings</h3>
          <ol role="list" aria-live="polite">
            {standings.map(({ racer, finished: crossedLine }, index) => {
              const opponent = OPPONENTS[racer - 1]
              return (
                <li key={racer} className={racer === 0 ? 'race-screen__player' : undefined}>
                  <span className="race-screen__place">{crossedLine ? PLACES[index] : '—'}</span>
                  <ResultCar file={opponent?.image ?? PLAYER_CAR_FILE}
                    width={opponent ? 384 : 288} height={opponent?.imageHeight ?? 216} />
                  <span className="race-screen__driver">{opponent?.name ?? driver}
                    {racer === 0 && <small> (you)</small>}
                  </span>
                  <span className="race-screen__crossing">{crossedLine ? 'Finished' : 'DNF'}</span>
                </li>
              )
            })}
          </ol>
        </section>
      )}
      <div className="race-screen__actions">
        <div className="race-screen__buttons">
          <button ref={actionRef} className="race-button race-button--primary" type="button"
            aria-disabled={starting || undefined}
            onClick={() => {
              if (starting) return
              if (phase === 'menu') onStart?.()
              else if (phase === 'paused') setPhase('running')
              else restartRace('running')
            }}>
            {{ menu: menuAction, paused: 'Resume', finished: 'Play again' }[phase]}
          </button>
          {phase === 'paused' && (
            <button className="race-button" type="button" onClick={() => restartRace('running')}>Restart race</button>
          )}
          {phase !== 'menu' && (
            <button className="race-button" type="button" onClick={() => restartRace()}>Main menu</button>
          )}
        </div>
        {phase !== 'paused' && (finished || resultSaveStatus) && (
          <div className="race-screen__save">
            <p ref={saveMessage} role="status" tabIndex={-1}>
              {dnf ? 'No race time was saved.' : resultSaveStatus ? saveMessages[resultSaveStatus] : 'Guest race · No result saved.'}
            </p>
            {resultSaveStatus === 'failed' && (
              <button className="race-button" type="button" onClick={() => {
                saveMessage.current?.focus()
                onRetry()
              }}>Retry saving</button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
