import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { AccountDialog } from './auth/AccountDialog'
import { AccountMenu, type AccountView } from './auth/AccountMenu'
import { SupabaseContext, useSupabaseClient } from './auth/supabase'
import { useAccount } from './auth/useAccount'
import { GameCanvas } from './game/GameCanvas'
import { useGameStore } from './gameStore'

const AdminPage = lazy(() => import('./admin/AdminPage'))
const base = import.meta.env.BASE_URL
const adminPath = new URL('admin', new URL(base, window.location.origin)).pathname
const admin = window.location.pathname.replace(/\/$/, '') === adminPath

export function App() {
  const client = useSupabaseClient()

  return <SupabaseContext value={client}><AppContent /></SupabaseContext>
}

function AppContent() {
  const account = useAccount()
  const [view, setView] = useState<AccountView | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const accountOpener = useRef<HTMLButtonElement | null>(null)

  useLayoutEffect(() => {
    if (!admin) return
    document.title = 'Admin Dashboard | TurboRace'
    // Also cover direct admin requests on hosts that serve the public SPA fallback.
    if (!document.querySelector('meta[name="robots"]')) {
      const robots = document.createElement('meta')
      robots.name = 'robots'
      robots.content = 'noindex'
      document.head.append(robots)
    }
  }, [])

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
        {admin ? <a className="game-brand" href={base}>TurboRace</a> : <h1 className="game-brand">TurboRace</h1>}
        <AccountMenu session={account.session} name={account.name} role={account.role} trigger={trigger}
          onOpen={openAccount} onRefresh={account.refreshAccess} />
      </header>
      <main id="main-content" tabIndex={-1}>
        {admin ? (
          <Suspense fallback={<p role="status">Loading Admin Dashboard…</p>}>
            <AdminPage account={account} onLogin={opener => openAccount('login', opener)} />
          </Suspense>
        ) : <GameCanvas playerName={account.name} accountOpen={view !== null} />}
      </main>
      {view && <AccountDialog view={view} session={account.session} onRetry={account.retryAccountData}
        onView={setView} onClose={() => setView(null)} />}
    </div>
  )
}
