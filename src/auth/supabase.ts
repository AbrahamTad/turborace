import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

// Let players race as guests when Supabase is missing or misconfigured.
function createAccountClient() {
  if (!url || !key || key === 'sb_publishable_your_key_here') return null

  try {
    return createClient(url, key)
  } catch {
    return null
  }
}

export const supabase = createAccountClient()
