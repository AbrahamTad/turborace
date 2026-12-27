import { useEffect, useRef, useState } from 'react'
import type Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import { DrivingControls } from './DrivingControls'
import { Leaderboard } from './Leaderboard'
import type { DrivingAction } from './race'
import { preloadTrack } from './raceAssets'
import { RaceHud } from './RaceHud'
import { RaceScreen } from './RaceScreen'
import { useRaceResultSaving } from './useRaceResultSaving'

// React shows the loading message and gives Phaser a place to put its canvas.
export function GameCanvas({ playerName, accountOpen }: { playerName?: string | null; accountOpen: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [startPending, setStartPending] = useState(false)
  const shouldMountGame = status === 'loading' || status === 'ready'
  const sessionKnown = useGameStore(state => state.session !== undefined)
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
    const host = hostRef.current
    if (!shouldMountGame || !host) return
    // Each run gets its own mount so a new canvas can start cleanly.
    const mount = document.createElement('div')
    mount.className = 'game__mount'
    host.append(mount)
    // Fetch the track images while the engine module downloads.
    const preloads = preloadTrack()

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
      preloads.forEach(link => link.remove())
      // Remove the old mount now because Phaser finishes cleanup on a later frame.
      mount.remove()
      game?.destroy(true)
      game = undefined
    }

    function fail() {
      if (active) {
        stop()
        setStartPending(false)
        setStatus('error')
      }
    }

    async function start() {
      try {
        bootTimeout = window.setTimeout(fail, 20_000)
        const { createGame } = await import('./createGame')
        // React may have removed the component while Phaser was loading.
        if (!active) return

        // The scene calls this function to tell React to hide the loading message.
        game = createGame(mount, heldControls, () => {
          if (!active) return

          window.clearTimeout(bootTimeout)
          resize.observe(mount)
          preloads.forEach(link => link.remove())
          setStatus('ready')
        })
      } catch {
        fail()
      }
    }

    void start()
    // React runs this cleanup when GameCanvas is removed.
    return stop
  }, [heldControls, shouldMountGame])

  useEffect(() => {
    if (!startPending || status !== 'ready' || !sessionKnown || accountOpen) return
    useGameStore.getState().restartRace('running')
    setStartPending(false)
  }, [accountOpen, sessionKnown, startPending, status])

  function startRace() {
    if (status === 'error') {
      window.location.reload()
      return
    }
    setStartPending(true)
    if (status !== 'ready') setStatus('loading')
  }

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

  const message = startPending
    ? status === 'ready' && !sessionKnown ? 'Checking login…' : 'Loading game…'
    : status === 'error' ? 'Could not load the track. Reload the page to try again.' : ''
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
        {shouldMountGame && (
          <div className={racing ? 'game' : 'game game--hidden'} aria-hidden="true">
            <div className="game__host" ref={hostRef} />
          </div>
        )}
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
      {phase !== 'running' && <RaceScreen phase={phase} actionRef={actionRef}
        resultRef={resultRef} playerName={playerName} saveStatus={saveStatus} onRetry={retry}
        onStart={startRace} starting={startPending} bootFailed={status === 'error'} />}
      <p className={status === 'error' ? 'driving-controls' : 'sr-only'} role="status">{message}</p>
      {(phase === 'menu' || phase === 'finished') && (
        <Leaderboard revision={revision} playerName={playerName} />
      )}
    </section>
  )
}
