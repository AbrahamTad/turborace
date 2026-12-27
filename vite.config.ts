import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// An older Supabase project may still use the public anon JWT.
function isPublicKey(key: string) {
  if (key.startsWith('sb_publishable_')) return true

  try {
    const payload = atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    return JSON.parse(payload).role === 'anon'
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const key = loadEnv(mode, '.', 'VITE_SUPABASE_').VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (key && !isPublicKey(key)) {
    throw new Error('Use a Supabase publishable or legacy anon key in VITE_SUPABASE_PUBLISHABLE_KEY.')
  }

  return {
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
