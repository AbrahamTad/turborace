import type { useAccount } from '../auth/useAccount'
import { roleLabels } from '../auth/useAccount'
import { useSupabase } from '../auth/supabase'
import { PlayerManagement } from './PlayerManagement'
import './admin.css'

export default function AdminPage({ account, onLogin }: {
  account: ReturnType<typeof useAccount>
  onLogin: (opener: HTMLButtonElement) => void
}) {
  const supabase = useSupabase()
  const { session, role, accessError, refreshAccess } = account

  return (
    <section className="admin" aria-labelledby="admin-title">
      <div className="admin__heading">
        <h1 id="admin-title">Admin <span>dashboard</span></h1>
        {(role === 'admin' || role === 'owner') && (
          <span className={`admin__role admin__role--${role}`}>{roleLabels[role]}</span>
        )}
      </div>
      {supabase === null ? <p>Accounts are unavailable.</p> : !supabase || session === undefined ? (
        <p role="status">Checking login…</p>
      ) : !session ? (
        <div className="admin__panel">
          <p>Sign in with an Admin or Owner account.</p>
          <button className="race-button race-button--primary" type="button"
            onClick={event => onLogin(event.currentTarget)}>Log In</button>
        </div>
      ) : accessError ? (
        <div className="admin__panel">
          <p role="alert">Could not verify access.</p>
          <button className="race-button" type="button" onClick={refreshAccess}>Try again</button>
        </div>
      ) : role === undefined ? (
        <p role="status">Checking Admin access…</p>
      ) : role === 'admin' || role === 'owner' ? (
        <PlayerManagement key={session.user.id + role} client={supabase} role={role}
          userId={session.user.id} token={session.access_token} onAccessDenied={refreshAccess} />
      ) : (
        <p className="admin__panel" role="status">This account does not have Admin access.</p>
      )}
    </section>
  )
}
