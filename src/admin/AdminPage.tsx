import { AccountPanel } from '../auth/AccountPanel'
import { supabase } from '../auth/supabase'
import { useGameStore } from '../gameStore'
import { PlayerManagement } from './PlayerManagement'
import './admin.css'

export function AdminPage() {
  const session = useGameStore(state => state.session)

  return (
    <main className="page admin">
      <a className="admin__back" href="/">← Back to TurboRace</a>
      <h1>Admin <span>dashboard</span></h1>
      <AccountPanel adminLogin />
      {supabase && session && <PlayerManagement client={supabase} key={session.user.id}
        userId={session.user.id} token={session.access_token} />}
    </main>
  )
}
