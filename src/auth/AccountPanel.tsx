import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'
import { useGameStore } from '../gameStore'
import { supabase } from './supabase'

function AccountForm({ client, adminLogin }: { client: SupabaseClient; adminLogin: boolean }) {
  const session = useGameStore((state) => state.session)
  const settings = useGameStore((state) => state.playerSettings)
  const userId = session?.user.id
  const [signingUp, setSigningUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!userId || adminLogin) return

    // Load settings outside the auth callback and cancel when the player changes.
    const request = new AbortController()
    async function loadSettings(id: string) {
      const { data } = await client.from('player_settings')
        .select('sound_enabled, control_scheme').eq('user_id', id)
        .abortSignal(request.signal).maybeSingle()
      if (!request.signal.aborted && data) useGameStore.getState().setPlayerSettings(id, data)
    }
    void loadSettings(userId)
    return () => request.abort()
  }, [adminLogin, client, userId])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    const form = event.currentTarget
    const fields = new FormData(form)
    const email = String(fields.get('email')).trim()
    const password = String(fields.get('password'))
    setBusy(true)
    setMessage('')

    try {
      if (signingUp) {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + window.location.pathname },
        })
        if (error) setMessage('Could not sign up. Check your email and try another password.')
        else if (!data.session) {
          form.reset()
          setSigningUp(false)
          setMessage('Check your email to confirm your account, then log in.')
        }
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password })
        if (error?.code === 'user_banned') setMessage('This account is restricted.')
        else if (error?.code === 'email_not_confirmed') setMessage('Confirm your email first, then log in.')
        else if (error) setMessage('Could not log in. Check your email and password.')
      }
    } catch {
      setMessage('Could not connect. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    setBusy(true)
    setMessage('')
    try {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) setMessage('Could not log out. Try again.')
      else setSigningUp(false)
    } catch {
      setMessage('Could not log out. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (session === undefined) return <p role="status">Checking login…</p>

  return (
    <>
      {session ? (
        <div className="account__session">
          <p>Signed in as <strong>{session.user.email}</strong></p>
          <button type="button" onClick={logout} disabled={busy}>Log out</button>
          {!adminLogin && settings && <p>Saved settings · Sound {settings.sound_enabled ? 'on' : 'off'} · {settings.control_scheme}</p>}
        </div>
      ) : (
        // Keep the game's keyboard controls from catching keys while filling in the form.
        <form className="account__form" onSubmit={submit} onKeyDown={event => event.stopPropagation()}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required minLength={signingUp ? 8 : undefined}
              autoComplete={signingUp ? 'new-password' : 'current-password'} />
          </label>
          <div className="account__actions">
            <button type="submit" disabled={busy}>{signingUp ? 'Sign up' : 'Log in'}</button>
            {!adminLogin && <button type="button" className="account__switch" disabled={busy} onClick={() => {
              setSigningUp(!signingUp)
              setMessage('')
            }}>{signingUp ? 'Back to login' : 'Create an account'}</button>}
          </div>
        </form>
      )}
      <p className="account__message" role="status">{message}</p>
    </>
  )
}

export function AccountPanel({ adminLogin = false }: { adminLogin?: boolean }) {
  useEffect(() => {
    const { setSession } = useGameStore.getState()
    if (!supabase) {
      setSession(null)
      return
    }

    // Supabase restores the session and tells the store when login changes.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  return (
    <section className="account" aria-labelledby="account-heading">
      <h2 id="account-heading">{adminLogin ? 'Admin sign-in' : 'Player account'}</h2>
      {supabase ? <AccountForm client={supabase} adminLogin={adminLogin} />
        : <p>Accounts are unavailable.{!adminLogin && ' You can still race as a guest.'}</p>}
    </section>
  )
}
