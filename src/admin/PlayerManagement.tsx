import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { roleLabels } from '../auth/useAccount'
import {
  changeRole, isAccessDenied, listActivity, listPlayers, managePlayer, playersPerPage,
  type AccountAction, type AccountFilter, type ActivityEntry, type PlayerAccount,
} from './adminApi'

const actionLabels = {
  restrict: 'Restrict account',
  unrestrict: 'Unrestrict account',
  delete: 'Delete account',
  clear_results: 'Clear race results',
  change_role: 'Change role',
}

const actionMessages = {
  restrict: 'Account restricted.',
  unrestrict: 'Account unrestricted.',
  delete: 'Account and game data deleted.',
  clear_results: 'Race results cleared.',
  change_role: 'Role updated.',
}

function playerName(player: PlayerAccount) {
  return player.display_name?.trim() || 'Unnamed player'
}

const confirmationText = { delete: 'DELETE', clear_results: 'CLEAR RESULTS', change_role: 'CHANGE ROLE' } as const

type Moderation = { player: PlayerAccount } & (
  { action: AccountAction } | { action: 'change_role'; nextRole: 'player' | 'admin' }
)

function ConfirmAction({ selection, onCancel, onConfirm }: {
  selection: Moderation
  onCancel: () => void
  onConfirm: (confirmation: string) => void
}) {
  const { player, action } = selection
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [confirmation, setConfirmation] = useState('')
  const requiredText = action === 'restrict' || action === 'unrestrict' ? undefined : confirmationText[action]
  const allowed = !requiredText || confirmation === requiredText

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    cancel.current?.focus()
    return () => element?.close()
  }, [])

  return (
    <dialog ref={dialog} className="admin__dialog" aria-labelledby="confirm-title"
      aria-describedby="confirm-description" onCancel={event => {
        event.preventDefault()
        onCancel()
      }}>
      <form onSubmit={event => {
        event.preventDefault()
        if (allowed) onConfirm(confirmation)
      }}>
        <h2 id="confirm-title">{actionLabels[action]}?</h2>
        <div id="confirm-description">
          <p><strong>{playerName(player)}</strong><br />{player.email ?? player.user_id}</p>
          {selection.action === 'change_role' && (
            <p>Change from {roleLabels[player.role]} to {roleLabels[selection.nextRole]}.</p>
          )}
          {action === 'delete' && <p>This permanently deletes the account, profile, settings and race results.</p>}
          {action === 'clear_results' && <p>This permanently deletes the account’s recorded race results.</p>}
          {action === 'restrict' && <p>This signs the player out and blocks account access.</p>}
          {action === 'unrestrict' && <p>This lets the player sign in again.</p>}
        </div>
        {requiredText && <label>
          Type {requiredText} to confirm
          <input value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" required />
        </label>}
        <div className="admin__actions">
          <button ref={cancel} type="button" onClick={onCancel}>Cancel</button>
          <button type="submit" className={action === 'delete' ? 'admin__danger' : 'admin__primary'}
            disabled={!allowed}>{actionLabels[action]}</button>
        </div>
      </form>
    </dialog>
  )
}

function Pagination({ label, page, hasNext, onPage }: {
  label: string
  page: number
  hasNext: boolean
  onPage: (page: number) => void
}) {
  if (!page && !hasNext) return null
  return (
    <nav className="admin__actions admin__pages" aria-label={label}>
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page + 1}</span>
      <button type="button" disabled={!hasNext} onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  )
}

function AdminActivity({ client, token, revision, onAccessDenied }: {
  client: SupabaseClient; token: string; revision: number; onAccessDenied: () => void
}) {
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState(0)
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const summary = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const request = new AbortController()
    void listActivity(client, page, request.signal).then(({ data, error }) => {
      if (request.signal.aborted) return
      setError(!!error)
      setEntries(data)
      if (error && isAccessDenied(error.code)) onAccessDenied()
    })
    return () => request.abort()
  }, [client, onAccessDenied, open, page, revision, retry, token])

  const activityLabels = { ...actionLabels, promote: 'Promoted', demote: 'Demoted' }
  return (
    <details className="admin__panel admin__activity" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary ref={summary}>Admin activity</summary>
      {error ? <p role="alert">Could not load activity. <button type="button" onClick={() => {
        summary.current?.focus()
        setError(false)
        setRetry(value => value + 1)
      }}>Try again</button></p> : !entries ? <p role="status">Loading activity…</p> : (
        <>
          {!entries.length && <p role="status">No activity on this page.</p>}
          <ul className="admin__activity-list" role="list">
            {entries.slice(0, playersPerPage).map(entry => (
              <li key={entry.id}>
                <strong>{activityLabels[entry.action]}</strong>
                <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
                <span>By {entry.actor_email ?? entry.actor_user_id ?? 'Database operator'}</span>
                <span>Account {entry.target_email ?? entry.target_user_id}</span>
                {entry.previous_role && entry.new_role && (
                  <span>{roleLabels[entry.previous_role]} → {roleLabels[entry.new_role]}</span>
                )}
              </li>
            ))}
          </ul>
          <Pagination label="Activity pages" page={page} hasNext={entries.length > playersPerPage} onPage={next => {
            summary.current?.focus()
            setEntries(null)
            setPage(next)
          }} />
        </>
      )}
    </details>
  )
}

export function PlayerManagement({ client, userId, token, role, onAccessDenied }: {
  client: SupabaseClient
  userId: string
  token: string
  role: 'admin' | 'owner'
  onAccessDenied: () => void
}) {
  const [filter, setFilter] = useState<AccountFilter>({ search: '', role: 'all', status: 'all', page: 0 })
  const [results, setResults] = useState<PlayerAccount[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [revision, setRevision] = useState(0)
  const [selection, setSelection] = useState<Moderation | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const focusAfterAction = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const target = focusAfterAction.current
    if (selection || !target) return
    focusAfterAction.current = null
    if (target.isConnected) target.focus()
    else heading.current?.focus()
  }, [selection])

  useEffect(() => {
    const request = new AbortController()
    void listPlayers(client, filter, request.signal).then(({ data, error }) => {
      if (request.signal.aborted) return
      const denied = error && isAccessDenied(error.code)
      if (denied) onAccessDenied()
      setLoadError(denied ? 'This account does not have Admin access.' : error ? 'Could not load accounts.' : '')
      setResults(data)
    })
    return () => request.abort()
  }, [client, filter, onAccessDenied, revision, token])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setResults(null)
    setLoadError('')
    setFilter({ search: String(fields.get('search')).trim(), role: String(fields.get('role')),
      status: String(fields.get('status')), page: 0 })
  }

  async function applyAction(request: Moderation, confirmation: string) {
    focusAfterAction.current = heading.current
    setSelection(null)
    setBusy(true)
    setMessage('')
    setActionError('')
    try {
      const { player, action } = request
      const { error } = request.action === 'change_role'
        ? await changeRole(client, player, request.nextRole, confirmation)
        : await managePlayer(client, player.user_id, request.action, confirmation)
      if (error) {
        if (isAccessDenied(error.code)) onAccessDenied()
        setActionError(['PT404', 'PT409', '42501'].includes(error.code) ? error.message : 'Could not update the account.')
      } else {
        setMessage(actionMessages[action])
      }
      setResults(null)
      setRevision(value => value + 1)
    } catch {
      setActionError('Could not update the account. Reload the list before trying again.')
    } finally {
      setBusy(false)
    }
  }

  function confirmAction(opener: HTMLButtonElement, action: Moderation) {
    focusAfterAction.current = opener
    setSelection(action)
  }

  return (
    <section className="admin__players" aria-labelledby="players-title">
      <h2 id="players-title" ref={heading} tabIndex={-1}>{role === 'owner' ? 'Role Management' : 'Players'}</h2>
      <form className="admin__search admin__panel" onSubmit={search}>
        <label className="admin__search-term">
          Search accounts
          <input name="search" type="search" placeholder="Email, display name or user ID" maxLength={200} />
        </label>
        <label>Role
          <select name="role" defaultValue="all">
            <option value="all">All roles</option>
            <option value="player">Player</option>
            <option value="admin">Admin</option>
            <option value="owner">Owner</option>
          </select>
        </label>
        <label>Status
          <select name="status" defaultValue="all">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="restricted">Restricted</option>
          </select>
        </label>
        <button type="submit" className="admin__primary" disabled={busy}>Search</button>
      </form>
      {message && <p className="admin__message" role="status">{message}</p>}
      {actionError && <p className="admin__message admin__message--error" role="alert">{actionError}</p>}
      {loadError ? (
        <p role="alert">{loadError} <button type="button" onClick={() => {
          heading.current?.focus()
          setLoadError('')
          setRevision(previous => previous + 1)
        }}>Try again</button></p>
      ) : !results && <p role="status">Loading accounts…</p>}
      <p className={results?.length === 0 ? undefined : 'sr-only'} role="status">
        {results && (results.length ? `Showing page ${filter.page + 1}, ${Math.min(results.length, playersPerPage)} accounts.`
          : 'No accounts found on this page.')}
      </p>
      <ul className="admin__list" role="list">
        {results?.slice(0, playersPerPage).map(player => {
          const canManage = player.user_id !== userId && player.role !== 'owner'
            && (role === 'owner' || player.role === 'player')
          const canChangeRole = canManage && role === 'owner'
            && (player.role === 'admin' || (player.email_verified && !player.restricted))
          const nextRole = player.role === 'admin' ? 'player' : 'admin'
          const statusAction = player.restricted ? 'unrestrict' : 'restrict'

          return (
            <li key={player.user_id}>
              <details>
                <summary>
                  <span className="admin__identity">
                    <strong>{playerName(player)}</strong>
                    {player.email && <small>{player.email}</small>}
                  </span>
                  <span className="admin__badges">
                    <span className={`admin__role admin__role--${player.role}`}>{roleLabels[player.role]}</span>
                    <span className={`admin__status${player.restricted ? ' admin__status--restricted' : ''}`}>
                      {player.restricted ? 'Restricted' : 'Active'}
                    </span>
                  </span>
                  <span className="admin__joined">{player.created_at ? <>Joined <time dateTime={player.created_at}>
                    {new Date(player.created_at).toLocaleDateString()}</time></> : 'Date unknown'}</span>
                </summary>
                <dl>
                  <div><dt>Email</dt><dd>{player.email ?? 'Unavailable'}</dd></div>
                  <div><dt>Email verified</dt><dd>{player.email_verified ? 'Yes' : 'No'}</dd></div>
                  <div><dt>User ID</dt><dd>{player.user_id}</dd></div>
                </dl>
                {canManage && <div className="admin__actions">
                  {canChangeRole && (
                    <button type="button" disabled={busy}
                      onClick={event => confirmAction(event.currentTarget, { player, action: 'change_role', nextRole })}>
                      {nextRole === 'admin' ? 'Promote to Admin' : 'Demote to Player'}
                    </button>
                  )}
                  <button type="button" disabled={busy}
                    onClick={event => confirmAction(event.currentTarget, { player, action: statusAction })}>
                    {actionLabels[statusAction]}
                  </button>
                  <button type="button" disabled={busy}
                    onClick={event => confirmAction(event.currentTarget, { player, action: 'clear_results' })}>
                    {actionLabels.clear_results}
                  </button>
                  <button type="button" className="admin__danger" disabled={busy}
                    onClick={event => confirmAction(event.currentTarget, { player, action: 'delete' })}>{actionLabels.delete}</button>
                </div>}
              </details>
            </li>
          )
        })}
      </ul>
      {results && <Pagination label="Account pages" page={filter.page} hasNext={results.length > playersPerPage} onPage={page => {
        heading.current?.focus()
        setResults(null)
        setFilter({ ...filter, page })
      }} />}
      {role === 'owner' && <AdminActivity client={client} token={token} revision={revision}
        onAccessDenied={onAccessDenied} />}
      {selection && <ConfirmAction selection={selection} onCancel={() => setSelection(null)}
        onConfirm={confirmation => void applyAction(selection, confirmation)} />}
    </section>
  )
}
