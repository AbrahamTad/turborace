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

- **React:** reusable components for the menus, HUD, leaderboard and account pages, with semantic HTML for the surrounding interface.
- **Phaser and HTML canvas:** the [racing scene](src/game/RacingScene.ts) renders the 2.5D track and cars, runs the game loop, and handles input and collisions separately from the React menus.
- **Zustand:** a shared store for race state, telemetry and account preferences, so React and Phaser can coordinate without passing state through every component.
- **TypeScript:** shared typed contracts help catch invalid state and data during development.
- **Supabase/PostgreSQL:** authentication, persistent profiles and results, RLS and database functions support access-controlled CRUD.
- **Vite and CSS:** development server, optimized production build and responsive styling without an additional UI framework.

## Run locally

Install Git and Node.js 20.19+ on the 20.x line, or 22.12+, with npm. Docker is needed only for the local Supabase stack and database tests.

Clone the repository (skip these two commands if you already have the project), then install dependencies and start the development server:

```sh
git clone https://github.com/AbrahamTad/turborace.git
cd turborace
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

2. On first setup, copy `.env.example` to `.env.local` (do not overwrite an existing configuration):

   ```sh
   test -f .env.local || cp .env.example .env.local
   ```

   Set `VITE_SUPABASE_URL` to the local API URL (normally `http://127.0.0.1:54321`) and `VITE_SUPABASE_PUBLISHABLE_KEY` to the publishable key from the CLI output or `npx supabase@3.5.0 status`. A legacy `anon` key also works. Treat Vite variables as public and keep secret keys, `service_role` keys and database passwords out of them and Git.
3. Restart Vite and open the local game on port 5173. Create a test account from the account menu with a password of at least eight characters. Open [local Mailpit](http://127.0.0.1:54324/) and follow the confirmation link. Choose **Log In** if the link returns you to a signed-out page.
4. Save a display name in **My Profile** and preferences in **Settings**. Sign in before starting a race. A valid finish saves your finish-line time from any position. DNF and guest finishes appear only in the race standings. A failed save can be retried from the result screen. Pending results can survive a reload in the same tab.

To check pending migrations on an existing local stack, run `npx supabase@3.5.0 db push --local --dry-run`. After confirming the intended target, apply them with `npx supabase@3.5.0 db push --local`. See the [Admin Dashboard guide](docs/admin.md) for role permissions and trusted operator setup.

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

The local production build reached median Lighthouse Performance scores of 97 on mobile and 100 on desktop. Accessibility, Best Practices and SEO scored 100 on both. See the [audit results, test coverage and benchmark conditions](docs/testing-performance.md#lighthouse-optimization).

## Deployment and known limitations

- **Public deployment / deployad sida:** not yet published or verified. The planned GitHub Pages address is `https://abrahamtad.github.io/turborace/`. Do not treat it as a live URL until the deployment succeeds and the game can be opened there. [Issue #16](https://github.com/AbrahamTad/turborace/issues/16) and [PR #42](https://github.com/AbrahamTad/turborace/pull/42) track CI and release work. A static host must serve the admin entry on direct visits to `/admin/` and handle `/admin` as a redirect or an SPA fallback.
- Supabase checks the session and result format, and accepts each race UUID once. The browser simulates the race and supplies its time, so a modified client can submit a fabricated plausible time. The rankings are for casual play.
- The sound preference is saved and controls Phaser mute. The current game has no audio assets.
- The [WCAG audit](docs/accessibility-audit.md) records keyboard, contrast, zoom and automated checks. Screen-reader use, physical phone checks and formal canvas flash testing remain open. The track is visual.
- Vite still warns about the 1.10 MB Phaser chunk. The browser requests it when the first race starts. Physical phone and hardware-accelerated performance remain unmeasured.


## Betygskriterier

Checklistan utgår från Medieinstitutets dokument *Examensarbete – Projektbeskrivning*, avsnittet Betygskriterier. Avbockade punkter har dokumenterat projektbevis; ej avbockade punkter är ofullständiga eller inte fullt verifierade. Checklistan är en självbedömning, inte ett beslut om betyg. Se även [detaljerade projektbevis](docs/requirements-checklist.md).

### G – Godkänt

**Design och planering**

- [x] Målgruppsanalys, referensspel och avgränsning. [Förstudie](https://github.com/AbrahamTad/turborace/issues/1)
- [x] Backlog och uppföljning i [GitHub Projects](https://github.com/users/AbrahamTad/projects/5/views/1) och [Issues](https://github.com/AbrahamTad/turborace/issues).
- [x] Wireframes och prototyp i Figma med UX/UI-principer. [Designplan](docs/figma-design.md). Kontrollera delningsåtkomsten inför inlämningen.
- [x] Design för minst två skärmstorlekar. [Designplan](docs/figma-design.md)
- [ ] Designens överensstämmelse med WCAG 2.1 fullt verifierad. [Tillgänglighetsgranskning](docs/accessibility-audit.md)

**Utveckling**

- [x] Modernt JavaScript-ramverk: React med TypeScript.
- [x] Databas som sparar och hämtar information: Supabase/PostgreSQL för profiler, inställningar och loppresultat.
- [x] State management och dynamiska, reaktiva och interaktiva komponenter: Zustand, React och Phaser. [Delat tillstånd](src/gameStore.ts)
- [x] Semantisk HTML för gränssnittet utanför spelcanvasen.
- [ ] WCAG 2.1 verifierat för hela webbappen, inklusive canvas, skärmläsare och återstående manuella tester. [Granskning](docs/accessibility-audit.md)
- [x] Responsiv webbapp vid minst två skärmstorlekar, kontrollerad i Chromium med mobil- och desktopvyer. [Webbläsartester](tests/browser/race.spec.ts)

**Dokumentation, versionshantering och leverans**

- [x] README med tekniska förberedelser, installations- och körinstruktioner samt G/VG-checklista.
- [ ] Verifierad publik länk i README och fungerande publicerad webbapp. [Issue #16](https://github.com/AbrahamTad/turborace/issues/16), [PR #42](https://github.com/AbrahamTad/turborace/pull/42)
- [x] Versionshantering med Git och GitHub.
- [x] Rapportutkast med engelsk sammanfattning, teknikval, planering, research och arbetsprocess. [Rapport](docs/exam-report.md)
- [ ] Slutlig rapport kontrollerad mot skolans sidkrav (2–3 sidor för G; 3–6 A4 för VG) och samtliga innehållskrav.
- [ ] Helhetskontroll utan brutna länkar, krascher eller störande navigeringsfel på slutversionen. [Öppet resultatbildfel #44](https://github.com/AbrahamTad/turborace/issues/44)

### VG – Väl godkänt

Alla G-krav måste också vara uppfyllda.

**Design**

- [x] Interaktiv Figma-prototyp med navigeringsflöden. [Figma-plan](docs/figma-design.md)
- [ ] Prototypen jämförd och verifierad mot slutproduktens utseende och beteende.
- [ ] Designen uppfyller hela WCAG 2.1 nivå A och AA.

**Utveckling och kvalitet**

- [x] Global state management med Zustand, delat mellan React och Phaser.
- [ ] Full WCAG 2.1 A/AA-överensstämmelse i koden, inklusive WAVE utan fel eller varningar. WAVE rapporterade inga fel eller kontrastfel i granskade vyer; varningar och övriga manuella kontroller återstår att verifiera. [Granskning](docs/accessibility-audit.md)
- [x] Optimeringsarbete med uppdelade filer, återanvändbara komponenter och mätningar av uppstart. [Prestanda](docs/testing-performance.md)
- [ ] Slutlig optimeringskontroll, inklusive kvarvarande varning för stor Phaser-chunk och prestanda på fysiska enheter.
- [x] Säker CRUD för behöriga användare, med databaskontroller och RLS. [Admin-behörigheter](docs/admin.md#permissions), [SQL-tester](supabase/tests)
- [x] Autentisering och behörighetskontroll före skyddade CRUD-operationer. Publik topplista är avsiktligt läsbar.
- [ ] Full responsivitet från mobil till stora skärmar verifierad även på fysiska enheter.

**Dokumentation, Git och leverans**

- [x] README beskriver teknikvalen och hur de används i implementationen.
- [x] Feature branches och pull requests. [PR-historik](https://github.com/AbrahamTad/turborace/pulls?q=is%3Apr)
- [x] Tydliga och informativa commits. [Commit-historik](https://github.com/AbrahamTad/turborace/commits/main/)
- [ ] Automatiserad kontinuerlig byggning och publicering till produktion utan manuella steg. CI är förberedd men publik deployment är inte verifierad. [PR #42](https://github.com/AbrahamTad/turborace/pull/42)
- [ ] Slutrapport på 3–6 A4-sidor med fördjupad analys, reflektion över arbetssteg och lärande, jämförelse av teknikval samt motivering av UX/UI och tillgänglighet. [Rapportutkast](docs/exam-report.md)
- [ ] Professionell och optimerad helhetsupplevelse med snabb laddning, tydlig feedback och fungerande användning över olika enheter och webbläsare. Full slutverifiering återstår.

Kraven för native-appar är inte tillämpliga eftersom TurboRace är en webbapp. Valfria extrafunktioner och ytterligare projektbevis finns i [projektets detaljerade checklista](docs/requirements-checklist.md).


## Exam materials

- [Final report in Swedish with English abstract](docs/exam-report.md)
- [Detailed project evidence](docs/requirements-checklist.md)
- [Teacher presentation and live demo](docs/exam-presentation.md)
- [Figma UI plan](docs/figma-design.md)
