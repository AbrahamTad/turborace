import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { isAccessDenied, listPlayers, managePlayer, playersPerPage,
  type AccountAction, type PlayerAccount } from './adminApi'

const actionLabels = {
  restrict: 'Restrict account',
  unrestrict: 'Unrestrict account',
  delete: 'Delete account',
}

const actionMessages = {
  restrict: 'Account restricted.',
  unrestrict: 'Account unrestricted.',
  delete: 'Account and game data deleted.',
}

interface Moderation {
  player: PlayerAccount
  action: AccountAction
}

function ConfirmAction({ player, action, onCancel, onConfirm }: Moderation & {
  onCancel: () => void
  onConfirm: (deleteConfirmation: string | null) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [confirmation, setConfirmation] = useState('')
  const deleting = action === 'delete'

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="admin__dialog" aria-labelledby="confirm-title" onCancel={onCancel}>
      <form onSubmit={event => {
        event.preventDefault()
        if (!deleting || confirmation === 'DELETE') onConfirm(deleting ? confirmation : null)
      }}>
        <h2 id="confirm-title">{actionLabels[action]}?</h2>
        <p><strong>{player.email ?? player.display_name ?? player.user_id}</strong></p>
        {deleting ? (
          <>
            <p>This permanently deletes the account, profile, settings and race results.</p>
            <label>
              Type DELETE to confirm
              <input value={confirmation} onChange={event => setConfirmation(event.target.value)}
                autoComplete="off" required />
            </label>
          </>
        ) : <p>{action === 'restrict' ? 'This signs the player out and blocks account access.'
          : 'This lets the player sign in again.'}</p>}
        <div className="admin__actions">
          <button type="button" onClick={onCancel} autoFocus>Cancel</button>
          <button type="submit" className={deleting ? 'admin__danger' : 'admin__primary'}
            disabled={deleting && confirmation !== 'DELETE'}>{actionLabels[action]}</button>
        </div>
      </form>
    </dialog>
  )
}

export function PlayerManagement({ client, userId, token }: { client: SupabaseClient; userId: string; token: string }) {
  const [filter, setFilter] = useState({ search: '', page: 0 })
  const [results, setResults] = useState<PlayerAccount[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [access, setAccess] = useState<'checking' | 'allowed' | 'denied'>('checking')
  const [revision, setRevision] = useState(0)
  const [selection, setSelection] = useState<Moderation | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const request = new AbortController()

    async function load() {
      const { data, error } = await listPlayers(client, filter.search, filter.page, request.signal)
      if (request.signal.aborted) return
      if (!error) setAccess('allowed')
      else if (isAccessDenied(error.code)) setAccess('denied')
      setLoadError(error ? 'Could not load players. Try again.' : '')
      setResults(error ? null : data)
    }

    void load()
    return () => request.abort()
  }, [client, filter, revision, token])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setResults(null)
    setFilter({ search: String(fields.get('search')).trim(), page: 0 })
  }

  function goToPage(page: number) {
    setResults(null)
    setFilter({ ...filter, page })
  }

  async function applyAction({ player, action }: Moderation, deleteConfirmation: string | null) {
    setSelection(null)
    setBusy(true)
    setMessage('')
    setActionError('')
    try {
      const { error } = await managePlayer(client, player.user_id, action, deleteConfirmation)
      if (error && isAccessDenied(error.code)) {
        setAccess('denied')
        setResults(null)
      } else if (error) {
        setActionError(['PT404', 'PT409'].includes(error.code) ? error.message : 'Could not update the account.')
      } else {
        setMessage(actionMessages[action])
        setResults(null)
        setRevision(previous => previous + 1)
      }
    } catch {
      setActionError('Could not update the account. Reload the player list before trying again.')
    } finally {
      setBusy(false)
    }
  }

  if (access === 'denied') return <p role="status">This account does not have Admin access.</p>
  if (loadError && !results) return (
    <p role="alert">{loadError} <button type="button" onClick={() => {
      setLoadError('')
      setRevision(previous => previous + 1)
    }}>Try again</button></p>
  )
  if (access === 'checking') {
    return <p role="status">Checking Admin access…</p>
  }

  return (
    <section className="admin__players" aria-labelledby="players-title">
      <h2 id="players-title">Players</h2>
      <form className="admin__search" onSubmit={search}>
        <label>
          Search players
          <input name="search" type="search" placeholder="Email, display name or user ID" maxLength={200} />
        </label>
        <button type="submit" className="admin__primary" disabled={busy}>Search</button>
      </form>
      {message && <p role="status">{message}</p>}
      {actionError && <p role="alert">{actionError}</p>}
      {!results && <p role="status">Loading players…</p>}
      {results?.length === 0 && <p>No players found.</p>}
      {Boolean(results?.length) && (
        <ul className="admin__list">
          {results?.slice(0, playersPerPage).map(player => {
            const status = player.restricted ? 'Restricted' : player.email_verified ? 'Active' : 'Email unverified'

            return (
              <li key={player.user_id}>
                <details>
                  <summary>
                    <span><strong>{player.display_name ?? player.email ?? player.user_id}</strong>
                      {player.display_name && player.email && <small>{player.email}</small>}</span>
                    <span>{player.is_admin ? 'Admin' : 'Player'} · {status}</span>
                  </summary>
                  <dl>
                    <div><dt>Display name</dt><dd>{player.display_name ?? 'Unset'}</dd></div>
                    <div><dt>Email verified</dt><dd>{player.email_verified ? 'Yes' : 'No'}</dd></div>
                    <div><dt>Joined</dt><dd>{player.created_at
                      ? new Date(player.created_at).toLocaleDateString() : 'Unknown'}</dd></div>
                    <div><dt>User ID</dt><dd>{player.user_id}</dd></div>
                  </dl>
                  {player.user_id !== userId && <div className="admin__actions">
                    {!player.is_admin && <button type="button" disabled={busy} onClick={() =>
                      setSelection({ player, action: player.restricted ? 'unrestrict' : 'restrict' })}>
                      {actionLabels[player.restricted ? 'unrestrict' : 'restrict']}
                    </button>}
                    <button type="button" className="admin__danger" disabled={busy}
                      onClick={() => setSelection({ player, action: 'delete' })}>{actionLabels.delete}</button>
                  </div>}
                </details>
              </li>
            )
          })}
        </ul>
      )}
      {results && (filter.page > 0 || results.length > playersPerPage) && (
        <div className="admin__actions">
          <button type="button" disabled={busy || filter.page === 0}
            onClick={() => goToPage(filter.page - 1)}>Previous</button>
          <span>Page {filter.page + 1}</span>
          <button type="button" disabled={busy || results.length <= playersPerPage}
            onClick={() => goToPage(filter.page + 1)}>Next</button>
        </div>
      )}
      {selection && <ConfirmAction {...selection} onCancel={() => setSelection(null)}
        onConfirm={confirmation => void applyAction(selection, confirmation)} />}
    </section>
  )
}
