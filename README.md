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
4. Run `npm run test:db` to check permissions in a disposable database.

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

Signing up creates a private profile and default settings. Open **My Profile** to save or clear your public display name. Open **Settings** to save sound and preferred driving controls or restore the defaults of sound on and keyboard controls. Changes are saved to the signed-in account.

## Race results and leaderboard

**Start race** starts the clock and sends the three computer drivers off the grid. A valid finish requires all three checkpoints in order and a forward crossing of the finish line. Pause stops the race clock. Once all three opponents have finished, a player who stays stopped for 10 seconds gets a **Did Not Finish (DNF)** result. A moving player can still finish fourth. Every race ends by 90 seconds of unpaused game time.

Sign in before starting to save a valid finish in any position. Your saved time is measured at your finish-line crossing, rounded to the nearest millisecond. Guest finishes and DNF outcomes appear in the race standings.

A Supabase database function verifies an active account session, assigns the result to that account, checks the submission, and processes each race UUID once. A pending result can be retried after a network error or a reload in the same browser tab. Personal best and the five most recent results use owner-only row-level security. Existing Admin and Owner moderation rules still apply.

After a race, the results screen names the winner, including computer-controlled drivers. The public rankings show the top 10 accounts by their fastest saved run. Runs rank by lowest time in milliseconds, then earliest database timestamp, then result UUID in ascending order for deterministic ties. Only rank, current display name (or “Player”), and finishing time are public. Use a display name you are comfortable showing publicly.

The server enforces account ownership and rejects malformed submissions and times below 14 seconds. The browser simulates the race and measures its time, so a modified client can fabricate a plausible submission. The leaderboard is suitable for casual play.

Apply migrations to an existing local database with `npx supabase@3.5.0 db push --local`.

## Admin dashboard

See the [Admin dashboard guide](docs/admin.md) for permissions, promoting a verified account, and verifying moderation locally.

## Testing and performance

See the [Issue #15 test and performance report](docs/testing-performance.md) for the automated checks, browser coverage and benchmark results.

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
