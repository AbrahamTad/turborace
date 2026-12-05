import { useEffect, useRef, useState } from 'react'
import type Phaser from 'phaser'

export function GameCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const host = hostRef.current!
    const mount = document.createElement('div')
    mount.className = 'game__mount'
    host.append(mount)

    let active = true
    let game: Phaser.Game | undefined
    let bootTimeout: number | undefined

    function stop() {
      active = false
      window.clearTimeout(bootTimeout)
      // Phaser destroys the game on a later frame. Detach this mount immediately.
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
        const { createGame } = await import('./createGame')
        if (!active) return

        bootTimeout = window.setTimeout(fail, 10_000)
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
    return stop
  }, [])

  const message = {
    loading: 'Loading game…',
    ready: 'Racing track ready.',
    error: 'Could not start the game. Reload the page to try again.',
  }[status]

  return (
    <section className="game" aria-label="Racing track">
      <div className="game__host" ref={hostRef} aria-hidden="true" />
      <p className={status === 'ready' ? 'sr-only' : 'game__status'} role="status">
        {message}
      </p>
    </section>
  )
}
