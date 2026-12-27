import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { defaultPlayerSettings, useGameStore, type PlayerSettings } from '../gameStore'
import type { AccountView } from './AccountMenu'
import { useSupabase } from './supabase'

const titles = { login: 'Log In', register: 'Create Account', profile: 'My Profile', settings: 'Settings' }

interface Props {
  view: AccountView
  session: Session | null | undefined
  onRetry: () => void
  onView: (view: AccountView) => void
  onClose: () => void
}

interface FormActivity {
  busy: boolean
  setBusy: (busy: boolean) => void
}

function AuthForm({ view, onView, onClose, client, busy, setBusy }: Pick<Props, 'onView' | 'onClose'> &
  FormActivity & { view: 'login' | 'register'; client: SupabaseClient }) {
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const email = String(fields.get('email')).trim()
    const password = String(fields.get('password'))
    setBusy(true)
    setNotice('')
    setError('')

    try {
      if (view === 'register') {
        const { data, error } = await client.auth.signUp({
          email, password, options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href },
        })
        if (error) setError('Could not create your account. Check your email and try another password.')
        else if (data.session) onClose()
        else {
          form.reset()
          setNotice('Check your email to confirm your account, then log in.')
        }
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password })
        if (error?.code === 'user_banned') setError('This account is restricted.')
        else if (error?.code === 'email_not_confirmed') setError('Confirm your email first, then log in.')
        else if (error) setError('Could not log in. Check your email and password.')
        else onClose()
      }
    } catch {
      setError('Could not connect. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <label>Email <input name="email" type="email" autoComplete="email" required autoFocus /></label>
      <label>Password <input name="password" type="password" required
        minLength={view === 'register' ? 8 : undefined}
        aria-describedby={view === 'register' ? 'password-help' : undefined}
        autoComplete={view === 'register' ? 'new-password' : 'current-password'} /></label>
      {view === 'register' && <p id="password-help" className="account-form__identity">Use at least 8 characters.</p>}
      <div className="account-form__actions">
        <button className="race-button race-button--primary" type="submit" aria-disabled={busy}>{titles[view]}</button>
        <button className="race-button" type="button" aria-disabled={busy}
          onClick={() => { if (!busy) onView(view === 'login' ? 'register' : 'login') }}>
          {view === 'login' ? 'Create Account' : 'Back to Log In'}
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

const nameError = 'Enter a display name of 1–40 characters without control characters, or leave it blank.'

function PreferencesForm({ view, client, user, name, settings, busy, setBusy }: FormActivity & {
  view: 'profile' | 'settings'
  client: SupabaseClient
  user: Session['user']
  name: string | null
  settings: PlayerSettings
}) {
  const [displayName, setDisplayName] = useState(name ?? '')
  const [sound, setSound] = useState(settings.sound_enabled)
  const [scheme, setScheme] = useState<string>(settings.control_scheme)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)
  const invalidName = error === nameError

  useEffect(() => {
    if (invalidName) nameInput.current?.focus()
  }, [invalidName])

  async function save(reset: boolean) {
    if (busy) return
    setNotice('')
    setError('')
    const nextName = reset ? null : displayName.trim() || null
    const controls = reset ? defaultPlayerSettings.control_scheme : scheme

    if (view === 'profile' && nextName && ([...nextName].length > 40 || /\p{Cc}/u.test(displayName))) {
      setError(nameError)
      if (invalidName) nameInput.current?.focus()
      return
    }
    if (view === 'settings' && controls !== 'keyboard' && controls !== 'mouse' && controls !== 'touch') {
      setError('Choose keyboard, mouse or touch controls.')
      return
    }

    setBusy(true)
    const accountError = view === 'profile' ? 'Could not save your profile.' : 'Could not save your settings.'
    try {
      if (view === 'profile') {
        const { data, error } = await client.rpc('save_player_profile', {
          target_user_id: user.id, new_display_name: nextName,
        })
        if (error) {
          setError(error.code === '23514' ? nameError : accountError)
          return
        }
        useGameStore.getState().setProfileName(user.id, data)
        setDisplayName(data ?? '')
        setNotice(data === null ? 'Display name cleared.' : 'Profile saved.')
      } else {
        const { data, error } = await client.rpc('save_player_settings', {
          target_user_id: user.id, new_sound_enabled: reset ? defaultPlayerSettings.sound_enabled : sound,
          new_control_scheme: controls,
        })
        if (error) {
          setError(accountError)
          return
        }
        const { sound_enabled, control_scheme } = data
        useGameStore.getState().setPlayerSettings(user.id, { sound_enabled, control_scheme })
        setSound(sound_enabled)
        setScheme(control_scheme)
        setNotice(reset ? 'Default settings restored.' : 'Settings saved.')
      }
    } catch {
      setError(accountError + ' Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="account-form" onSubmit={event => {
      event.preventDefault()
      void save(false)
    }}>
      {view === 'profile' ? (
        <>
          <p className="account-form__identity">{user.email}</p>
          <label>Display name
            <input ref={nameInput} name="name" autoComplete="nickname" autoFocus value={displayName} readOnly={busy}
              aria-invalid={invalidName || undefined}
              aria-describedby={invalidName ? 'display-name-help account-save-error' : 'display-name-help'}
              onChange={event => {
                setDisplayName(event.target.value)
                if (invalidName) setError('')
              }} />
          </label>
          <p id="display-name-help" className="account-form__identity">Up to 40 characters. Shown on the public leaderboard.</p>
        </>
      ) : (
        <>
          <label className="account-form__check">
            <input name="sound" type="checkbox" autoFocus checked={sound} disabled={busy}
              onChange={event => setSound(event.target.checked)} /> Game sound
          </label>
          <label>Preferred controls
            <select name="scheme" value={scheme} disabled={busy} onChange={event => setScheme(event.target.value)}>
              <option value="keyboard">Keyboard</option>
              <option value="mouse">Mouse</option>
              <option value="touch">Touch</option>
            </select>
          </label>
        </>
      )}
      <div className="account-form__actions">
        <button className="race-button race-button--primary" type="submit" aria-disabled={busy}>Save changes</button>
        <button className="race-button" type="button" aria-disabled={busy} onClick={() => void save(true)}>
          {view === 'profile' ? 'Clear display name' : 'Reset to defaults'}
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p id="account-save-error" role="alert">{error}</p>}
    </form>
  )
}

export function AccountDialog(props: Props) {
  const supabase = useSupabase()
  const { view } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const status = useGameStore(state => state.accountDataStatus)
  const name = useGameStore(state => state.profileName)
  const settings = useGameStore(state => state.playerSettings)
  const isAuth = view === 'login' || view === 'register'

  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    element?.querySelector<HTMLInputElement>('.account-form input')?.focus()
    return () => element?.close()
  }, [])

  return (
    <dialog className="account account-dialog" ref={dialog} aria-labelledby="account-dialog-title"
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => {
        event.preventDefault()
        if (!busy) props.onClose()
      }}>
      <div className="account-dialog__heading">
        <h2 id="account-dialog-title">{titles[view]}</h2>
        <button type="button" className="account-dialog__close" aria-label="Close account window"
          aria-disabled={busy} onClick={() => { if (!busy) props.onClose() }}><span aria-hidden="true">×</span></button>
      </div>
      {!supabase ? <p>Accounts are unavailable. Guest racing is available.</p>
        : isAuth ? (
          <AuthForm key={view} view={view} client={supabase} busy={busy} setBusy={setBusy}
            onView={props.onView} onClose={props.onClose} />
        ) : !props.session ? <p role="status">Log in to manage your account.</p>
          : status === 'error' ? (
            <div className="account-form">
              <p role="alert">Could not load your profile and settings.</p>
              <button type="button" className="race-button" onClick={props.onRetry}>Try again</button>
            </div>
          ) : status === 'loading' || !settings ? <p role="status">Loading your profile and settings…</p>
            : <PreferencesForm key={view + props.session.user.id} view={view} client={supabase}
              user={props.session.user} name={name} settings={settings} busy={busy} setBusy={setBusy} />}
    </dialog>
  )
}
