import { useEffect, useRef, useState } from 'react'
import { useGameStore } from '../gameStore'
import type { DrivingAction } from './race'

const groups = [
  { label: 'Steering', buttons: [
    { action: 'left', label: 'Steer left', text: '←' },
    { action: 'right', label: 'Steer right', text: '→' },
  ] },
  { label: 'Pedals', buttons: [
    { action: 'brake', label: 'Brake', text: 'Brake' },
    { action: 'accelerate', label: 'Gas (accelerate)', text: 'Gas' },
  ] },
] as const

export function DrivingControls({ held }: { held: Set<DrivingAction> }) {
  const presses = useRef(new Map<number | string, DrivingAction>())
  const [active, setActive] = useState<ReadonlySet<DrivingAction>>(() => new Set())

  function updatePress(source: number | string, action?: DrivingAction) {
    if (action) {
      if (useGameStore.getState().phase !== 'running') return
      presses.current.set(source, action)
    } else if (!presses.current.delete(source)) {
      return
    }

    // Track each finger or key separately, since two can hold the same button.
    held.clear()
    for (const pressed of presses.current.values()) held.add(pressed)
    setActive(new Set(held))
  }

  useEffect(() => {
    function clear() {
      if (!presses.current.size) return
      presses.current.clear()
      held.clear()
      setActive(new Set())
    }

    const unsubscribe = useGameStore.subscribe((current, previous) => {
      if (current.phase !== previous.phase || current.raceVersion !== previous.raceVersion) clear()
    })
    window.addEventListener('blur', clear)
    window.addEventListener('pagehide', clear)
    document.addEventListener('visibilitychange', clear)
    return () => {
      unsubscribe()
      window.removeEventListener('blur', clear)
      window.removeEventListener('pagehide', clear)
      document.removeEventListener('visibilitychange', clear)
      presses.current.clear()
      held.clear()
    }
  }, [held])

  return (
    <div className="game-controls">
      {groups.map(({ label, buttons }) => (
        <div className="game-controls__group" role="group" aria-label={label} key={label}>
          {buttons.map(({ action, label: name, text }) => (
            <button
              key={action}
              className="game-controls__button"
              type="button"
              aria-label={name}
              data-held={active.has(action)}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                event.currentTarget.setPointerCapture(event.pointerId)
                updatePress(event.pointerId, action)
              }}
              onPointerUp={(event) => updatePress(event.pointerId)}
              onPointerCancel={(event) => updatePress(event.pointerId)}
              onLostPointerCapture={(event) => updatePress(event.pointerId)}
              onKeyDown={(event) => {
                if (event.key !== ' ' && event.key !== 'Enter') return
                event.preventDefault()
                if (!event.repeat) updatePress(event.key, action)
              }}
              onKeyUp={(event) => {
                if (event.key !== ' ' && event.key !== 'Enter') return
                event.preventDefault()
                updatePress(event.key)
              }}
              onBlur={() => {
                updatePress(' ')
                updatePress('Enter')
              }}
            >
              {text}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
