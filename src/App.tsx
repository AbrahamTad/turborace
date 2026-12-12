import { AccountPanel } from './auth/AccountPanel'
import { GameCanvas } from './game/GameCanvas'

// The race screens and player account share the same page.
export function App() {
  return (
    <main className="page">
      <h1 className="game-brand">TurboRace</h1>
      <GameCanvas />
      <AccountPanel />
    </main>
  )
}
