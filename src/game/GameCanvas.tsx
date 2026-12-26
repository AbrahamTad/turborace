import { useEffect, useRef, useState } from 'react'
import type Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import { DrivingControls } from './DrivingControls'
import { Leaderboard } from './Leaderboard'
import type { DrivingAction } from './race'
import { RaceHud } from './RaceHud'
import { RaceScreen } from './RaceScreen'
import { useRaceResultSaving } from './useRaceResultSaving'

// React shows the loading message and gives Phaser a place to put its canvas.
export function GameCanvas({ playerName }: { playerName?: string | null }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [heldControls] = useState(() => new Set<DrivingAction>())
  const { status: saveStatus, revision, retry } = useRaceResultSaving()
  const phase = useGameStore((state) => state.phase)
  const previousPhase = useRef(phase)
  const raceNotice = useGameStore(state => {
    if (state.phase !== 'running') return ''
    if (state.progress.laps) return 'You finished. Waiting for the other drivers.'
    return state.standings.every(driver => driver.racer === 0 || driver.finished)
      ? 'The other drivers have finished. Keep driving to finish.' : ''
  })
  const controlScheme = useGameStore(state => state.playerSettings?.control_scheme ?? 'keyboard')
  const setPhase = useGameStore((state) => state.setPhase)

  useEffect(() => {
    const host = hostRef.current!
    // Each run gets its own mount so a new canvas can start cleanly.
    const mount = document.createElement('div')
    mount.className = 'game__mount'
    host.append(mount)

    let active = true
    let game: Phaser.Game | undefined
    let bootTimeout: number | undefined
    const resize = new ResizeObserver(() => {
      const scale = game?.scale
      if (scale?.getParentBounds()) scale.refresh()
    })

    function stop() {
      active = false
      window.clearTimeout(bootTimeout)
      resize.disconnect()
      // Remove the old mount now because Phaser finishes cleanup on a later frame.
      mount.remove()
      game?.destroy(true)
      game = undefined
    }

    function fail() {
      if (active) {
        stop()
        setStatus('error')
      }
    }

    async function start() {
      try {
        // Load Phaser after the component mounts, so the page can appear first.
        const { createGame } = await import('./createGame')
        // React may have removed the component while Phaser was loading.
        if (!active) return

        // Show an error if the scene never reports that it is ready.
        bootTimeout = window.setTimeout(fail, 10_000)
        // The scene calls this function to tell React to hide the loading message.
        game = createGame(mount, heldControls, () => {
          if (!active) return

          window.clearTimeout(bootTimeout)
          resize.observe(mount)
          setStatus('ready')
        })
      } catch {
        fail()
      }
    }

    void start()
    // React runs this cleanup when GameCanvas is removed.
    return stop
  }, [heldControls])

  useEffect(() => {
    const changed = previousPhase.current !== phase
    previousPhase.current = phase
    if (status !== 'ready' || !changed || document.activeElement?.closest('.account')) return
    // Let players read the outcome before moving on to the replay button.
    const target = phase === 'finished' ? resultRef.current : actionRef.current
    target?.focus()
  }, [status, phase])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented) return
      if (event.target instanceof Element && event.target.closest('.account')) return
      const { phase, setPhase } = useGameStore.getState()
      if (phase === 'running' || phase === 'paused') {
        event.preventDefault()
        setPhase(phase === 'running' ? 'paused' : 'running')
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  const message = {
    loading: 'Loading game…',
    ready: 'Racing track ready.',
    error: 'Could not start the game. Reload the page to try again.',
  }[status]
  const racing = status === 'ready' && phase === 'running'

  return (
    <section className={racing ? 'race race--running' : 'race'} aria-label="Racing track">
      {racing && (
        <div className="race-toolbar">
          <RaceHud />
          <button ref={actionRef} className="race-button" type="button" onClick={() => setPhase('paused')}>
            Pause
          </button>
        </div>
      )}
      {racing && <p className={raceNotice ? 'driving-controls' : 'sr-only'} role="status">{raceNotice}</p>}
      <div className={racing ? 'race-playfield race-playfield--running' : 'race-playfield'}>
        <div className={status === 'ready' && !racing ? 'game game--hidden' : 'game'}>
          <div className="game__host" ref={hostRef} aria-hidden="true" />
          <p className={status === 'ready' ? 'sr-only' : 'game__status'} role="status">
            {message}
          </p>
        </div>
        {racing && <DrivingControls held={heldControls} />}
      </div>
      {racing && (
        <p className="driving-controls">
          <span>{controlScheme === 'keyboard' ? 'Hold the arrow keys or on-screen buttons to drive.'
            : 'Press and hold the on-screen buttons to drive.'}</span>
          <span><kbd><span aria-hidden="true">↑</span><span className="sr-only">Up arrow</span></kbd> Accelerate</span>
          <span><kbd><span aria-hidden="true">↓</span><span className="sr-only">Down arrow</span></kbd> Brake</span>
          <span><kbd><span aria-hidden="true">←</span><span className="sr-only">Left arrow</span></kbd> Steer left</span>
          <span><kbd><span aria-hidden="true">→</span><span className="sr-only">Right arrow</span></kbd> Steer right</span>
          <span><kbd>Esc</kbd> Pause</span>
        </p>
      )}
      {status === 'ready' && phase !== 'running' && <RaceScreen phase={phase} actionRef={actionRef}
        resultRef={resultRef} playerName={playerName} saveStatus={saveStatus} onRetry={retry} />}
      {status === 'ready' && (phase === 'menu' || phase === 'finished') && (
        <Leaderboard revision={revision} playerName={playerName} />
      )}
    </section>
  )
}
