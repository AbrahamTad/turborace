import { GameCanvas } from './game/GameCanvas'

export function App() {
  return (
    <main className="page">
      <h1>Turbo<span>Race</span></h1>
      <GameCanvas />
      <p className="driving-controls">
        <span><kbd>↑</kbd> Accelerate</span>
        <span><kbd>↓</kbd> Brake</span>
        <span><kbd>←</kbd> Steer left</span>
        <span><kbd>→</kbd> Steer right</span>
      </p>
    </main>
  )
}
