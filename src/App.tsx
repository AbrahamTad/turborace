import { AccountPanel } from './auth/AccountPanel'
import { GameCanvas } from './game/GameCanvas'

// App shows the page and key guide. GameCanvas takes care of the game.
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
      <AccountPanel />
    </main>
  )
}
