import { useRef, useState } from 'react'
import { AdminPage } from './admin/AdminPage'
import { AccountDialog } from './auth/AccountDialog'
import { AccountMenu, type AccountView } from './auth/AccountMenu'
import { useAccount } from './auth/useAccount'
import { GameCanvas } from './game/GameCanvas'
import { useGameStore } from './gameStore'

export function App() {
  const account = useAccount()
  const [view, setView] = useState<AccountView | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const admin = ['/admin', '/admin/'].includes(window.location.pathname)

  function openAccount(next: AccountView) {
    const { phase, setPhase } = useGameStore.getState()
    if (phase === 'running') setPhase('paused')
    setView(next)
  }

  return (
    <div className="page">
      <header className="site-header">
        {admin ? <a className="game-brand" href="/">TurboRace</a> : <h1 className="game-brand">TurboRace</h1>}
        <AccountMenu session={account.session} name={account.name} role={account.role} trigger={trigger}
          onOpen={openAccount} onRefresh={account.refreshAccess} />
      </header>
      <main>
        {admin ? <AdminPage account={account} onLogin={() => openAccount('login')} /> : <GameCanvas playerName={account.name} />}
      </main>
      {view && <AccountDialog view={view} session={account.session} name={account.name} onName={account.setName}
        onView={setView} onClose={() => {
          setView(null)
          requestAnimationFrame(() => trigger.current?.focus())
        }} />}
    </div>
  )
}
