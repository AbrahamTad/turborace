import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// An older Supabase project may still use the public anon JWT.
function isPublicKey(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true

  try {
    const payload = atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    return JSON.parse(payload).role === 'anon'
  } catch {
    return false
  }
}

function isProjectUrl(url: string) {
  try {
    const parsed = new URL(url)
    return ['https:', 'http:'].includes(parsed.protocol) && parsed.pathname === '/' &&
      !parsed.username && !parsed.password && !parsed.search && !parsed.hash
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_SUPABASE_')
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  const url = env.VITE_SUPABASE_URL?.trim()
  if (key && !isPublicKey(key)) {
    throw new Error('Use a Supabase publishable or legacy anon key in VITE_SUPABASE_PUBLISHABLE_KEY.')
  }
  if (url && !isProjectUrl(url)) {
    throw new Error('Use the base Supabase project URL without credentials, a path, query parameters or a fragment.')
  }

  return {
    // Vite normally exposes every VITE_ variable. Only pass the two public values.
    envPrefix: [],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url ?? ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(key ?? ''),
    },
    plugins: [react()],
    build: {
      rolldownOptions: {
        input: ['index.html', 'admin/index.html'],
      },
    },
    resolve: {
      // The race uses its own physics and has no dependency on Phaser's Matter plugin.
      alias: [{ find: /^phaser$/, replacement: 'phaser/dist/phaser-arcade-physics.js' }],
    },
  }
})
