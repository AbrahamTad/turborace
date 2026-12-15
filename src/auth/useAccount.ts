import { useCallback, useEffect, useState } from 'react'
import { useGameStore } from '../gameStore'
import { supabase } from './supabase'

export const roleLabels = { player: 'Player', admin: 'Admin', owner: 'Owner' } as const
export type AccountRole = keyof typeof roleLabels

export function useAccount() {
  const session = useGameStore(state => state.session)
  const userId = session?.user.id
  const token = session?.access_token
  const [profile, setProfile] = useState<{ userId: string; name: string | null }>()
  const [access, setAccess] = useState<{ token: string; role: AccountRole | null; error: boolean }>()
  const [revision, setRevision] = useState(0)
  const refreshAccess = useCallback(() => setRevision(value => value + 1), [])

  useEffect(() => {
    const setSession = useGameStore.getState().setSession
    if (!supabase) {
      setSession(null)
      return
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    const request = new AbortController()

    void client.from('profiles').select('display_name').eq('user_id', userId)
      .abortSignal(request.signal).maybeSingle().then(({ data }) => {
        if (!request.signal.aborted && data) setProfile({ userId, name: data.display_name })
      })
    void client.from('player_settings').select('sound_enabled, control_scheme').eq('user_id', userId)
      .abortSignal(request.signal).maybeSingle().then(({ data }) => {
        if (!request.signal.aborted && data) useGameStore.getState().setPlayerSettings(userId, data)
      })
    return () => request.abort()
  }, [userId])

  useEffect(() => {
    if (!supabase || !token) return
    const client = supabase
    const checkedToken = token
    let request: AbortController | undefined

    function checkAccess() {
      request?.abort()
      const current = new AbortController()
      request = current
      void client.rpc('current_account_role').abortSignal(current.signal).then(({ data, error }) => {
        if (current.signal.aborted) return
        const role = data === 'player' || data === 'admin' || data === 'owner' ? data : null
        setAccess({ token: checkedToken, role, error: !!error })
      })
    }

    checkAccess()
    window.addEventListener('focus', checkAccess)
    const interval = window.setInterval(() => {
      if (!document.hidden) checkAccess()
    }, 30_000)
    return () => {
      request?.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', checkAccess)
    }
  }, [token, revision])

  const currentAccess = access?.token === token && token ? access : undefined
  return {
    session,
    name: profile?.userId === userId ? profile?.name : undefined,
    role: currentAccess?.role,
    accessError: currentAccess?.error ?? false,
    setName: (id: string, name: string | null) => setProfile({ userId: id, name }),
    refreshAccess,
  }
}
