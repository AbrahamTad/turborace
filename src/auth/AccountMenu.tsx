import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { AccountRole } from './useAccount'
import { useSupabase } from './supabase'
import './account.css'

export type AccountView = 'login' | 'register' | 'profile' | 'settings'

interface Props {
  session: Session | null | undefined
  name: string | null | undefined
  role: AccountRole | null | undefined
  trigger: RefObject<HTMLButtonElement | null>
  onOpen: (view: AccountView) => void
  onRefresh: () => void
}

export function AccountMenu({ session, name, role, trigger, onOpen, onRefresh }: Props) {
  const supabase = useSupabase()
  const container = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const identity = session ? name?.trim() || 'Unnamed player' : 'Account'
  const initials = [...identity.trim()][0]?.toLocaleUpperCase() ?? 'T'

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function show(view: AccountView) {
    setOpen(false)
    onOpen(view)
  }

  async function logOut() {
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) setError('Could not log out. Try again.')
      else {
        setOpen(false)
        trigger.current?.focus()
      }
    } catch {
      setError('Could not log out. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="account account-menu" ref={container}
      onBlur={event => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={event => {
        event.stopPropagation()
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          setOpen(false)
          trigger.current?.focus()
        }
      }}>
      <button ref={trigger} className="account-menu__trigger" type="button" aria-expanded={open}
        aria-controls="account-navigation" disabled={session === undefined}
        onClick={() => {
          if (!open && session) onRefresh()
          setOpen(!open)
        }}>
        <span className="account-menu__avatar" aria-hidden="true">{session ? initials : '○'}</span>
        <span className="account-menu__identity">{identity}</span>
        <span className="sr-only">{session ? ', account options' : ' options'}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      <nav className="account-menu__dropdown" id="account-navigation" aria-label="Account" hidden={!open}>
        {session && <p className="account-menu__name">{identity}</p>}
        <a href={import.meta.env.BASE_URL} onClick={event => {
          if (window.location.pathname === import.meta.env.BASE_URL) {
            event.preventDefault()
            setOpen(false)
            trigger.current?.focus()
          }
        }}>Play TurboRace</a>
        {session ? (
          <>
            <button type="button" onClick={() => show('profile')}>My Profile</button>
            <button type="button" onClick={() => show('settings')}>Settings</button>
            {(role === 'admin' || role === 'owner') && <a href={`${import.meta.env.BASE_URL}admin/`}>Admin Dashboard</a>}
            <button type="button" disabled={busy} onClick={() => void logOut()}>Log Out</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => show('login')}>Log In</button>
            <button type="button" onClick={() => show('register')}>Create Account</button>
          </>
        )}
        {error && <p className="account-menu__error" role="alert">{error}</p>}
      </nav>
    </div>
  )
}
