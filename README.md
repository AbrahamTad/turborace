# TurboRace

TurboRace is a single-player 2.5D arcade racer built as a Frontend Developer examensarbete. Complete one lap through three checkpoints against three computer-controlled drivers. Play as a guest or sign in to save a valid finish and compare your best time on the public leaderboard.

## Features

- One track with keyboard, mouse and touch controls, a race HUD, pause, replay and standings.
- Rule-based opponents that slow for bends, look for gaps to pass and brake for traffic. Contact can slow and deflect cars and triggers visual feedback.
- Email registration and login, a public display name, saved preferences, a personal best and five recent results.
- Public top 10 with one best time per account. Ties use save time and then result UUID. The public response exposes rank, display name and time.
- Admin Dashboard for account moderation. Owners can also manage Admin roles and view the audit log.

## Screenshots

<details open>
<summary>Main menu and race HUD</summary>

![TurboRace guest menu showing the Start race button and track artwork](docs/screenshots/menu.png)

![TurboRace in a running race showing the track, speed, checkpoint counter, timer and Pause button](docs/screenshots/race.png)

</details>

Screenshots were captured from the local application in Chromium in guest mode.

## Technologies

React renders the menus, HUD, leaderboard and account pages. Phaser runs the game loop and draws the track inside a canvas mounted by React. Zustand shares race state, telemetry and account preferences between React and Phaser. TypeScript defines the types they share. Supabase provides email authentication and a PostgreSQL database with Row Level Security (RLS) and database functions. Vite builds the app, and the interface uses plain CSS.

## Run locally

Use Node.js 20.19+ on the 20.x line, or 22.12+, with npm.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the local game](http://127.0.0.1:5173/). With no Supabase environment variables, guest play works and account features are unavailable.

Press **↑** to accelerate, **↓** to brake, **←** and **→** to steer, and **Esc** to pause or resume. For mouse steering, move the pointer left or right over the track and hold an on-screen pedal. For touch, hold the on-screen arrows and pedals. Finish by crossing all three checkpoints in order and crossing the checkered line going forward. A player can finish fourth. The race ends when everyone finishes, when the player stays stopped for 10 continuous seconds after all opponents finish, or at 90 seconds of unpaused game time. Unfinished drivers receive **Did Not Finish (DNF)**.

## Supabase setup

### Local accounts and leaderboard

1. Start Docker. From the repository root, start the local stack. On a fresh stack it applies the migrations in [supabase/migrations](supabase/migrations).

   ```sh
   npx supabase@3.5.0 start
   ```

2. On first setup, copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the local API URL (normally `http://127.0.0.1:54321`) and `VITE_SUPABASE_PUBLISHABLE_KEY` to the publishable key from the CLI output or `npx supabase@3.5.0 status`. A legacy `anon` key also works. Treat Vite variables as public and keep secret keys, `service_role` keys and database passwords out of them and Git.
3. Restart Vite and open the local game on port 5173. Create a test account from the account menu with a password of at least eight characters. Open [local Mailpit](http://127.0.0.1:54324/) and follow the confirmation link. Choose **Log In** if the link returns you to a signed-out page.
4. Save a display name in **My Profile** and preferences in **Settings**. Sign in before starting a race. A valid finish saves your finish-line time from any position. DNF and guest finishes appear only in the race standings. A failed save can be retried from the result screen. Pending results can survive a reload in the same tab.

To check pending migrations on an existing local stack, run `npx supabase@3.5.0 db push --dry-run`. After confirming the intended target, apply them with `npx supabase@3.5.0 db push`. See the [Admin Dashboard guide](docs/admin.md) for role permissions and trusted operator setup.

### Hosted database

For a project you administer, create a Supabase project, copy its URL and publishable key into `.env.local`, then review the target and migrations.

```sh
npx supabase@3.5.0 login
npx supabase@3.5.0 link --project-ref YOUR_PROJECT_REF
npx supabase@3.5.0 db push --remote --dry-run
npx supabase@3.5.0 db push --remote
```

Enable email signup and confirmation. Set the Auth Site URL to the intended app address and allow the exact local app URL (`http://127.0.0.1:5173/` for the steps above) while testing. Configure email delivery as needed. [Supabase custom SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp)

## Checks and production build

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm test` | Vitest unit tests for racing, results and shared state |
| `npx playwright install chromium` then `npm run test:browser` | Chromium runs a production build with fictional Supabase responses |
| `npm run test:db` | Real migrations, RLS and database functions in disposable Docker containers |
| `npm run build` then `npm run preview` | Build and preview `dist/` locally |

See [testing and performance](docs/testing-performance.md) for the automated coverage, measured startup results and benchmark conditions.

## Deployment and known limitations

- Public deployment is pending. [Issue #16](https://github.com/AbrahamTad/turborace/issues/16) and [PR #42](https://github.com/AbrahamTad/turborace/pull/42) track CI and release work. A static host must support direct visits to `/admin`.
- Supabase checks the session and result format, and accepts each race UUID once. The browser simulates the race and supplies its time, so a modified client can submit a fabricated plausible time. The rankings are for casual play.
- The sound preference is saved and controls Phaser mute. The current game has no audio assets.
- The [WCAG audit](docs/accessibility-audit.md) records keyboard, contrast, zoom and automated checks. Screen-reader use, physical phone checks and formal canvas flash testing remain open. The track is visual.
- Vite still warns about the size of the lazy Phaser chunk. The benchmark measured startup in software Canvas on one machine. Hardware-accelerated and physical phone performance remain unmeasured.

## Exam materials

- [Final report in Swedish with English abstract](docs/exam-report.md)
- [G/VG evidence checklist](docs/requirements-checklist.md)
- [Teacher presentation and live demo](docs/exam-presentation.md)
- [Figma UI plan](docs/figma-design.md)
