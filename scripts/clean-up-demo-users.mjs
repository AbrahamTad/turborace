import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const root = fileURLToPath(new URL('../', import.meta.url))
const apiUrl = 'http://127.0.0.1:54321'
const dockerHost = 'unix:///var/run/docker.sock'
const database = 'supabase_db_turborace'
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const fixtureEmailPattern = /^(?:e2e-\d+@example\.test|turborace-check-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}@example\.com)$/
const demoEmailPattern = /^[a-z]+\.[a-z]+@example\.test$/

function run(command, args, options = {}) {
  try {
    return execFileSync(command, args, {
      cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...options,
    }).trim()
  } catch {
    // CLI output can contain local database credentials and API keys.
    throw new Error(`${command} failed while checking or updating the local stack.`)
  }
}

function query(sql, variables) {
  const values = Object.entries(variables).flatMap(([key, value]) => ['-v', `${key}=${value}`])
  return run('docker', ['--host', dockerHost, 'exec', '-i', database,
    'psql', '-XAtq', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', ...values], { input: sql })
}

function readPlan(path) {
  let plan
  try {
    plan = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    throw new Error('Provide a readable JSON manifest of confirmed local fixtures.')
  }
  if (!Array.isArray(plan) || !plan.length) throw new Error('The manifest must be a non-empty array.')
  for (const entry of plan) {
    if (!entry || !uuidPattern.test(entry.id) || !fixtureEmailPattern.test(entry.oldEmail)
      || !demoEmailPattern.test(entry.newEmail) || typeof entry.displayName !== 'string'
      || !/^\p{L}+(?:[ '-]\p{L}+)+$/u.test(entry.displayName) || [...entry.displayName].length > 40) {
      throw new Error('Use an exact UUID, a recognized fixture email, a fictional name, and a readable example.test email.')
    }
  }
  for (const field of ['id', 'oldEmail', 'newEmail']) {
    if (new Set(plan.map(entry => entry[field])).size !== plan.length) {
      throw new Error(`The manifest contains a duplicate ${field}.`)
    }
  }
  return plan
}

function inspect(entry) {
  const result = query(`
    select json_build_object(
      'email', u.email, 'displayName', p.display_name,
      'owner', exists (select 1 from private.admin_users a where a.user_id = u.id and a.role = 'owner'),
      'eligible', u.is_anonymous is not true and u.deleted_at is null
        and u.email_confirmed_at is not null and coalesce(u.email_change, '') = ''
        and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')
        and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email'),
      'collision', exists (
        select 1 from auth.users other where other.id <> u.id and lower(other.email) = :'newEmail'
      )
    )
    from auth.users u left join public.profiles p on p.user_id = u.id
    where u.id = :'id'::uuid;
  `, { id: entry.id, newEmail: entry.newEmail })
  const account = result ? JSON.parse(result) : null
  if (!account || !account.eligible || account.owner || account.collision
    || ![entry.oldEmail, entry.newEmail].includes(account.email)
    || (account.displayName !== null && account.displayName !== entry.displayName)) {
    throw new Error(`Fixture ${entry.id} failed preflight. Check its email, profile, account type, and destination.`)
  }
  return account
}

function saveProfile(entry) {
  const saved = query(`
    insert into public.profiles (user_id, display_name)
    select u.id, :'displayName' from auth.users u
    where u.id = :'id'::uuid and u.email = :'newEmail'
      and not exists (select 1 from private.admin_users a where a.user_id = u.id and a.role = 'owner')
    on conflict (user_id) do update set display_name = excluded.display_name
      where public.profiles.display_name is null or public.profiles.display_name = excluded.display_name
    returning user_id;
  `, { id: entry.id, newEmail: entry.newEmail, displayName: entry.displayName })
  if (saved !== entry.id) throw new Error(`Profile update failed for ${entry.id}. Check the manifest and rerun.`)
}

function localAuthClient() {
  const binding = run('docker', ['--host', dockerHost, 'port', 'supabase_kong_turborace', '8000/tcp'])
  const env = { ...process.env, DOCKER_HOST: dockerHost }
  delete env.DOCKER_CONTEXT
  let status
  try {
    status = JSON.parse(run('npx', ['--yes', 'supabase@3.5.0', 'status', '-o', 'json'], { env }))
  } catch {
    throw new Error('Could not read the local Supabase CLI status.')
  }
  if (!binding.split('\n').some(address => /^(?:127\.0\.0\.1|0\.0\.0\.0):54321$/.test(address))
    || status.API_URL !== apiUrl || !status.SECRET_KEY) {
    throw new Error('Expected the running TurboRace Supabase stack at http://127.0.0.1:54321.')
  }
  return createClient(apiUrl, status.SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }) },
  })
}

async function main() {
  const [path, mode, ...extra] = process.argv.slice(2)
  if (!path || (mode !== undefined && mode !== '--apply') || extra.length) {
    throw new Error('Usage: node scripts/clean-up-demo-users.mjs <local-manifest.json> [--apply]')
  }
  const plan = readPlan(path)
  const supabase = localAuthClient()

  for (const entry of plan) {
    const account = inspect(entry)
    const { data, error } = await supabase.auth.admin.getUserById(entry.id)
    if (error || data.user?.email !== account.email) {
      throw new Error(`Local Auth API did not match the database for ${entry.id}.`)
    }
    const label = account.email === entry.newEmail && account.displayName === entry.displayName
      ? 'Already complete' : mode === '--apply' ? 'Planned' : 'Dry run'
    console.log(`${label}: ${entry.id} ${entry.oldEmail} → ${entry.displayName} <${entry.newEmail}>`)
  }

  if (mode !== '--apply') return
  for (const entry of plan) {
    const account = inspect(entry)
    if (account.email !== entry.newEmail) {
      const { data, error } = await supabase.auth.admin.updateUserById(entry.id, { email: entry.newEmail })
      if (error || data.user?.email !== entry.newEmail) {
        throw new Error(`Auth email update failed for ${entry.id}. Check the local stack and rerun.`)
      }
    }
    if (account.displayName !== entry.displayName) saveProfile(entry)
    const verified = inspect(entry)
    if (verified.email !== entry.newEmail || verified.displayName !== entry.displayName) {
      throw new Error(`Verification failed for ${entry.id}. Check the local stack and rerun.`)
    }
    console.log(`Verified: ${entry.id} ${verified.displayName} <${verified.email}>`)
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
