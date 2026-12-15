# TurboRace

A 2.5D arcade racing game built for my
Frontend Developer examensarbete.

## Getting started

Use Node.js 20.19+ or 22.12+ with npm. The current build opens a playable Phaser track.

```sh
npm ci              # Install dependencies from the lockfile
npm run dev          # Start the local Vite server
npm run typecheck    # Check TypeScript
npm run build        # Create the production build in dist/
```

Open the address printed by Vite to drive. Use **↑** to accelerate, **↓** to brake, and **←** and **→** to steer. The car slows down off the road. Cross all three checkpoints in order and drive forward over the checkered finish line to count a lap.

## Player accounts

The game works as a guest. To enable accounts, copy `.env.example` to `.env.local`. Add the Supabase project URL and publishable key. Older projects can use a legacy `anon` key. Keep secret keys, `service_role` keys and database passwords out of Vite and Git.

### Local setup

1. Start Docker and run `npx supabase@3.5.0 start`.
2. Put the local API URL and publishable key in `.env.local`. Run `npm run dev` on port 5173.
3. Use Mailpit at `http://127.0.0.1:54324` to confirm your signup email.
4. Run `npx supabase@3.5.0 test db` to check permissions.

### Hosted setup

1. Create a Supabase project and copy its URL and publishable key from the Connect panel into `.env.local`.
2. Run the following to apply the database migration.

   ```sh
   npx supabase@3.5.0 login
   npx supabase@3.5.0 link --project-ref YOUR_PROJECT_REF
   npx supabase@3.5.0 db push --remote
   ```

3. In Auth settings, enable email signup and confirmation. Set the Site URL to your game and allow `http://localhost:5173/` for testing.
4. Restart Vite. To send emails outside your project team, set up a mail provider. [Custom SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp)

Signing up creates a private profile and default settings. Players can only read their own results. Result saving will use a trusted server.

## Admin dashboard

See the [Admin dashboard guide](docs/admin.md) for permissions, promoting a verified account, and verifying moderation locally.

## Planned technologies
- React
- TypeScript
- Phaser
- Zustand
- Supabase (PostgreSQL)
- Tailwind CSS

## Features
- Single-player racing
- Computer-controlled opponents
- Keyboard, mouse and touch controls
- User authentication
- Saved race results
- Leaderboard
