import type { SupabaseClient } from '@supabase/supabase-js'

export const playersPerPage = 25

export interface PlayerAccount {
  user_id: string
  email: string | null
  display_name: string | null
  created_at: string | null
  email_verified: boolean
  restricted: boolean
  is_admin: boolean
}

export type AccountAction = 'restrict' | 'unrestrict' | 'delete'

export async function listPlayers(client: SupabaseClient, search: string, page: number, signal: AbortSignal) {
  const { data, error } = await client.rpc('admin_list_players', { search_text: search, page_number: page })
    .abortSignal(signal)
  return { data: data as PlayerAccount[] | null, error }
}

export function managePlayer(client: SupabaseClient, playerId: string, action: AccountAction,
  deleteConfirmation: string | null) {
  return client.rpc('admin_manage_player', {
    target_user_id: playerId,
    requested_action: action,
    confirmed_user_id: playerId,
    delete_confirmation: deleteConfirmation,
  })
}

export function isAccessDenied(code: string) {
  return ['42501', 'PGRST301', 'PGRST302', 'PGRST303'].includes(code)
}
