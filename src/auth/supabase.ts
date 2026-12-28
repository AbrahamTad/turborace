import { createContext, useContext, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const accountsConfigured = url && key && key !== 'sb_publishable_your_key_here'
let clientRequest: Promise<SupabaseClient | null> | undefined

// undefined while the client is loading, null when accounts are unavailable.
export const SupabaseContext = createContext<SupabaseClient | null | undefined>(undefined)

export function useSupabase() {
  return useContext(SupabaseContext)
}

export function useSupabaseClient() {
  const [client, setClient] = useState<SupabaseClient | null | undefined>(accountsConfigured ? undefined : null)

  useEffect(() => {
    if (!url || !key || !accountsConfigured) return
    let mounted = true
    clientRequest ??= import('@supabase/supabase-js')
      .then(({ createClient }) => createClient(url, key))
      .catch(() => null)
    void clientRequest.then(result => {
      if (mounted) setClient(result)
    })
    return () => { mounted = false }
  }, [])

  return client
}
