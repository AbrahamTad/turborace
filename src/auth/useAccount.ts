import { useCallback, useEffect, useState } from 'react'
import { defaultPlayerSettings, useGameStore } from '../gameStore'
import { useSupabase } from './supabase'

export const roleLabels = { player: 'Player', admin: 'Admin', owner: 'Owner' } as const
export type AccountRole = keyof typeof roleLabels

export function useAccount() {
  const supabase = useSupabase()
  const session = useGameStore(state => state.session)
  const userId = session?.user.id
  const token = session?.access_token
  const name = useGameStore(state => state.profileName)
  const [dataRevision, setDataRevision] = useState(0)
  const [access, setAccess] = useState<{ token: string; role: AccountRole | null; error: boolean }>()
  const [revision, setRevision] = useState(0)
  const refreshAccess = useCallback(() => setRevision(value => value + 1), [])

  function retryAccountData() {
    if (!userId) return
    useGameStore.getState().setAccountData(userId, 'loading')
    setDataRevision(value => value + 1)
  }

  useEffect(() => {
    const setSession = useGameStore.getState().setSession
    if (supabase === undefined) return
    if (!supabase) {
      setSession(null)
      return
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [supabase])

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    const request = new AbortController()

    const setData = useGameStore.getState().setAccountData

    void Promise.all([
      client.from('profiles').select('display_name').eq('user_id', userId)
        .abortSignal(request.signal).maybeSingle(),
      client.from('player_settings').select('sound_enabled, control_scheme').eq('user_id', userId)
        .abortSignal(request.signal).maybeSingle(),
    ]).then(([profile, settings]) => {
      if (request.signal.aborted) return
      setData(userId, profile.error || settings.error ? 'error' : {
        profileName: profile.data?.display_name ?? null,
        playerSettings: settings.data ?? defaultPlayerSettings,
      })
    }).catch(() => {
      if (!request.signal.aborted) setData(userId, 'error')
    })
    return () => request.abort()
  }, [supabase, dataRevision, userId])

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
  }, [supabase, token, revision])

  const currentAccess = access?.token === token && token ? access : undefined
  return {
    session,
    name,
    role: currentAccess?.role,
    accessError: currentAccess?.error ?? false,
    retryAccountData,
    refreshAccess,
  }
}
