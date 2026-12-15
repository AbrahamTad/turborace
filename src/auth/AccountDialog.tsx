import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { useGameStore } from '../gameStore'
import type { AccountView } from './AccountMenu'
import { supabase } from './supabase'

const titles = { login: 'Log In', register: 'Create Account', profile: 'My Profile', settings: 'Settings' }

interface Props {
  view: AccountView
  session: Session | null | undefined
  name: string | null | undefined
  onName: (userId: string, name: string | null) => void
  onView: (view: AccountView) => void
  onClose: () => void
}

function AccountForm({ view, session, name, onName, onView, onClose, client }: Props & { client: SupabaseClient }) {
  const settings = useGameStore(state => state.playerSettings)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const isAuth = view === 'login' || view === 'register'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    setBusy(true)
    setNotice('')
    setError('')

    try {
      if (isAuth) {
        const email = String(fields.get('email')).trim()
        const password = String(fields.get('password'))
        if (view === 'register') {
          const { data, error } = await client.auth.signUp({
            email, password, options: { emailRedirectTo: new URL('/', window.location.origin).href },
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
        return
      }

      if (!session) return
      const userId = session.user.id
      if (view === 'profile') {
        const displayName = String(fields.get('name')).trim() || null
        const { data, error } = await client.from('profiles').update({ display_name: displayName })
          .eq('user_id', userId).select('display_name').single()
        if (error) setError('Could not save your profile.')
        else {
          if (useGameStore.getState().session?.user.id === userId) onName(userId, data.display_name)
          setNotice('Profile saved.')
        }
      } else {
        const scheme = fields.get('scheme')
        if (scheme !== 'keyboard' && scheme !== 'mouse' && scheme !== 'touch') return
        const preferences = { sound_enabled: fields.has('sound'), control_scheme: scheme }
        const { data, error } = await client.from('player_settings').update(preferences)
          .eq('user_id', userId).select('sound_enabled, control_scheme').single()
        if (error) setError('Could not save your settings.')
        else {
          useGameStore.getState().setPlayerSettings(userId, data)
          setNotice('Settings saved.')
        }
      }
    } catch {
      setError('Could not connect. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  if (!isAuth && !session) return <p role="status">Log in to manage your account.</p>

  return (
    <form className="account-form" onSubmit={submit}>
      {isAuth && (
        <>
          <label>Email <input name="email" type="email" autoComplete="email" required autoFocus /></label>
          <label>Password <input name="password" type="password" required
            minLength={view === 'register' ? 8 : undefined}
            autoComplete={view === 'register' ? 'new-password' : 'current-password'} /></label>
        </>
      )}
      {view === 'profile' && (
        <>
          <p className="account-form__identity">{session?.user.email}</p>
          <label>Display name <input name="name" autoComplete="nickname" autoFocus maxLength={40}
            defaultValue={name ?? ''} /></label>
        </>
      )}
      {view === 'settings' && (settings ? (
        <>
          <label className="account-form__check">
            <input name="sound" type="checkbox" defaultChecked={settings.sound_enabled} /> Game sound
          </label>
          <label>Preferred controls
            <select name="scheme" defaultValue={settings.control_scheme}>
              <option value="keyboard">Keyboard</option>
              <option value="mouse">Mouse</option>
              <option value="touch">Touch</option>
            </select>
          </label>
        </>
      ) : <p role="status">Settings are unavailable. Try reopening after signing in again.</p>)}
      <div className="account-form__actions">
        {(view !== 'settings' || settings) && <button className="race-button race-button--primary"
          type="submit" disabled={busy}>{isAuth ? titles[view] : 'Save changes'}</button>}
        {isAuth && <button className="race-button" type="button" disabled={busy}
          onClick={() => onView(view === 'login' ? 'register' : 'login')}>
          {view === 'login' ? 'Create Account' : 'Back to Log In'}
        </button>}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

export function AccountDialog(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog className="account account-dialog" ref={dialog} aria-labelledby="account-dialog-title"
      onKeyDown={event => event.stopPropagation()}
      onCancel={event => {
        event.preventDefault()
        props.onClose()
      }}>
      <div className="account-dialog__heading">
        <h2 id="account-dialog-title">{titles[props.view]}</h2>
        <button type="button" className="account-dialog__close" aria-label="Close account window"
          onClick={props.onClose}>×</button>
      </div>
      {supabase ? <AccountForm key={props.view + (props.session?.user.id ?? '')} {...props} client={supabase} />
        : <p>Accounts are unavailable. Guest racing is available.</p>}
    </dialog>
  )
}
