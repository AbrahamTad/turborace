import { useEffect, useRef, useState } from 'react'
import type Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import { CHECKPOINTS, RACER_NAMES } from './race'

function RaceControls() {
  // React only needs an update when a lap or checkpoint changes.
  const { laps, checkpoints } = useGameStore((state) => state.progress)
  const restartRace = useGameStore((state) => state.restartRace)
  const standings = useGameStore((state) => state.standings)
  const finishers = standings.filter((entry) => entry.finished)

  return (
    <div className="race-controls">
      <p className="sr-only" aria-live="polite">
        Laps {laps}. Checkpoints {checkpoints} of {CHECKPOINTS.length}.
      </p>
      <button type="button" onClick={restartRace}>Restart race</button>
      {finishers.length > 0 && (
        <div aria-live="polite">
          <h2>Finishing order</h2>
          <ol>
            {finishers.map(({ racer }) => <li key={racer}>{RACER_NAMES[racer]}</li>)}
          </ol>
        </div>
      )}
    </div>
  )
}

// React shows the loading message and gives Phaser a place to put its canvas.
export function GameCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const host = hostRef.current!
    // Each run gets its own mount so a new canvas can start cleanly.
    const mount = document.createElement('div')
    mount.className = 'game__mount'
    host.append(mount)

    let active = true
    let game: Phaser.Game | undefined
    let bootTimeout: number | undefined

    function stop() {
      active = false
      window.clearTimeout(bootTimeout)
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
        game = createGame(mount, () => {
          if (!active) return

          window.clearTimeout(bootTimeout)
          setStatus('ready')
        })
      } catch {
        fail()
      }
    }

    void start()
    // React runs this cleanup when GameCanvas is removed.
    return stop
  }, [])

  const message = {
    loading: 'Loading game…',
    ready: 'Racing track ready.',
    error: 'Could not start the game. Reload the page to try again.',
  }[status]

  return (
    <section aria-label="Racing track">
      <div className="game">
        <div className="game__host" ref={hostRef} aria-hidden="true" />
        <p className={status === 'ready' ? 'sr-only' : 'game__status'} role="status">
          {message}
        </p>
      </div>
      {status === 'ready' && <RaceControls />}
    </section>
  )
}
