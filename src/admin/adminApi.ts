import type { SupabaseClient } from '@supabase/supabase-js'
import type { AccountRole } from '../auth/useAccount'

export const playersPerPage = 25

export interface PlayerAccount {
  user_id: string
  email: string | null
  display_name: string | null
  created_at: string | null
  email_verified: boolean
  restricted: boolean
  role: AccountRole
}

export type AccountAction = 'restrict' | 'unrestrict' | 'delete' | 'clear_results'

export interface AccountFilter {
  search: string
  role: string
  status: string
  page: number
}

export interface ActivityEntry {
  id: number
  created_at: string
  actor_user_id: string | null
  actor_email: string | null
  target_user_id: string
  target_email: string | null
  action: AccountAction | 'promote' | 'demote'
  previous_role: AccountRole | null
  new_role: AccountRole | null
}

export async function listPlayers(client: SupabaseClient, filter: AccountFilter, signal: AbortSignal) {
  const { data, error } = await client.rpc('admin_list_accounts', {
    search_text: filter.search, page_number: filter.page, role_filter: filter.role, status_filter: filter.status,
  }).abortSignal(signal)
  return { data: data as PlayerAccount[] | null, error }
}

export function managePlayer(client: SupabaseClient, playerId: string, action: AccountAction, confirmation: string) {
  return client.rpc('admin_manage_player', {
    target_user_id: playerId, requested_action: action, confirmed_user_id: playerId,
    delete_confirmation: confirmation || null,
  })
}

export function changeRole(client: SupabaseClient, player: PlayerAccount, role: 'player' | 'admin', confirmation: string) {
  return client.rpc('admin_set_account_role', {
    target_user_id: player.user_id, expected_role: player.role, requested_role: role, confirmation,
  })
}

export async function listActivity(client: SupabaseClient, page: number, signal: AbortSignal) {
  const { data, error } = await client.rpc('admin_list_activity', { page_number: page }).abortSignal(signal)
  return { data: data as ActivityEntry[] | null, error }
}

export function isAccessDenied(code: string) {
  return ['42501', 'PGRST301', 'PGRST302', 'PGRST303'].includes(code)
}
