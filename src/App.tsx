import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  const accountOpener = useRef<HTMLButtonElement | null>(null)
  const homePath = import.meta.env.BASE_URL
  const adminPath = `${homePath}admin`
  const admin = [adminPath, `${adminPath}/`, `${adminPath}/index.html`].includes(window.location.pathname)

  useEffect(() => {
    document.title = admin ? 'Admin Dashboard | TurboRace' : 'TurboRace'
  }, [admin])

  useLayoutEffect(() => {
    const opener = accountOpener.current
    if (view || !opener) return
    accountOpener.current = null
    if (opener.isConnected) opener.focus()
    else trigger.current?.focus()
  }, [view])

  function openAccount(next: AccountView, opener = trigger.current) {
    const { phase, setPhase } = useGameStore.getState()
    if (phase === 'running') setPhase('paused')
    accountOpener.current = opener
    setView(next)
  }

  return (
    <div className="page">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="site-header">
        {admin ? <a className="game-brand" href={homePath}>TurboRace</a> : <h1 className="game-brand">TurboRace</h1>}
        <AccountMenu session={account.session} name={account.name} role={account.role} trigger={trigger}
          onOpen={openAccount} onRefresh={account.refreshAccess} />
      </header>
      <main id="main-content" tabIndex={-1}>
        {admin ? <AdminPage account={account} onLogin={opener => openAccount('login', opener)} /> : <GameCanvas playerName={account.name} />}
      </main>
      {view && <AccountDialog view={view} session={account.session} onRetry={account.retryAccountData}
        onView={setView} onClose={() => setView(null)} />}
    </div>
  )
}
