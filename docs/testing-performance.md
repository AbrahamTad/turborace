# TurboRace testing and performance

[Issue #15](https://github.com/AbrahamTad/turborace/issues/15) starts from `ceca543`, the merge commit for PR #40. The feature branch matched the freshly fetched `origin/main` before work began.

## Test commands

Run `npm ci` first. The browser suite needs Chromium from Playwright. The database suite needs Docker.

| Command | Scope |
| --- | --- |
| `npm run typecheck` | TypeScript project check |
| `npm run build` | TypeScript and production Vite build |
| `npm test` | Acceleration, braking, steering, checkpoint order, invalid laps, finish timing and standings, restart, AI passing and yielding, impacts and recovery, account changes and result eligibility |
| `npx playwright install chromium` then `npm run test:browser` | Production build in Chromium. Full keyboard race, pause and resume, finish focus, save failure and retry, clean restart, profile and settings save/reload/reset, mouse and multi-touch driving, mobile reflow and axe WCAG 2.1 A/AA checks |
| `npm run test:db` | All existing Supabase pgTAP suites in disposable PostgreSQL 17 with the Supabase Auth and project migrations |

The browser suite uses a fictional account and intercepted Supabase responses. The SQL suites exercise the actual RLS, RPCs, account roles and permissions. The database runner initializes its own temporary data directory and publishes no ports.

## Test results

| Check | Passed | Failed |
| --- | ---: | ---: |
| TypeScript and production build | 2 | 0 |
| Unit tests | 13 | 0 |
| Chromium browser tests | 4 | 0 |
| Chromium WebGL startup and driving check | 1 | 0 |
| Supabase pgTAP assertions across four suites | 155 | 0 |

Chromium completed a full lap through keyboard input and observed all three checkpoints, finish focus, a failed save followed by a successful retry, personal results and replay. Mouse and multi-touch presses changed the HUD speed. At 320 px portrait and 844 × 390 landscape, the controls fit within the viewport and the page had no horizontal overflow. Axe found zero WCAG 2.1 A/AA rule violations in the scanned menu and running HUD. A separate Chromium launch let Phaser select WebGL and verified that it loaded the new player texture, accelerated and paused.

## Production build sizes

Vite reports decimal kB. The first chunk contains the page and account UI. The game loads the Phaser chunk lazily.

| File | Before | After |
| --- | ---: | ---: |
| Entry JavaScript | 483.96 kB (138.35 kB gzip) | 483.97 kB (138.35 kB gzip) |
| Lazy Phaser/game JavaScript | 1,213.23 kB (325.99 kB gzip) | 1,103.19 kB (293.04 kB gzip) |
| Total JavaScript | 1,697.20 kB (464.34 kB gzip) | 1,587.16 kB (431.39 kB gzip) |
| Full `dist` directory | 7,377.76 kB | 5,592.29 kB |
| Player image preloaded by Phaser | 905.50 kB | 46.30 kB |
| Menu image | 2,252.03 kB | 1,435.78 kB |

Phaser previously downloaded a 1,152 × 864 PNG and scaled it to 288 pixels wide for the car texture. The WebP serves the smaller texture size directly. It preserves transparency and the original aspect ratio. The menu uses lossless WebP at its original dimensions, with identical decoded RGB pixels. Together these two images save 1.68 MB.

The Phaser package includes an Arcade distribution without Matter. TurboRace implements vehicle movement and collision detection in its own code, so it can use that distribution while keeping both renderers and the existing lazy import. The lazy chunk is 110.04 kB smaller before gzip and 32.95 kB smaller after gzip. Vite still warns because this chunk exceeds its 500 kB threshold. A more aggressive Phaser custom build would need ongoing feature and renderer checks. [Phaser distribution guide](https://www.phaser.io/oss/docs/phaser/getting-started/set-up-dev-environment), [Phaser custom builds](https://phaser.io/news/2024/05/phaser-compressor-released)

## Benchmark method

The benchmark used production previews in Chromium 161.0.8219.4 on WSL2 with a Ryzen 7 5700U. Each run started with a fresh browser context, a disabled cache, a 1280 × 800 viewport at 1× device scale, and simulated 40 ms latency with 10 Mbps download and 5 Mbps upload. The script intercepted Supabase traffic. The previews served uncompressed response bodies.

The script alternates build order across five pairs. Readiness is timed from navigation start to the Start race screen being inserted. The second startup metric waits until the menu image decodes. With the accelerator held, the script waits for 25 km/h and then samples eight seconds of Phaser’s animation-frame callbacks. Frame intervals determine FPS. The callback CPU timings include synchronous update and render submission. Both builds use Phaser’s Canvas fallback for this comparison.

To reproduce the comparison, build both versions with the same fictional Supabase values in one shell. This places the baseline outside the existing worktrees.

```sh
export VITE_SUPABASE_URL=https://turborace-fixture.invalid
export VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test_fixture
baseline_dir=$(mktemp -d)
printf '%s\n' "$baseline_dir"
git archive ceca543 | tar -x -C "$baseline_dir"
(cd "$baseline_dir" && npm ci && npm run build)
npm run build
```

Start the previews in separate terminals. Use the baseline directory printed above for the first command.

```sh
npm run preview -- --host 127.0.0.1 --port 4215 --strictPort --bypass-lock --outDir /path/to/baseline/dist
npm run preview -- --host 127.0.0.1 --port 4218 --strictPort --bypass-lock
npm run bench:race -- http://127.0.0.1:4215 http://127.0.0.1:4218
```

## Before and after

Each column shows the median of five runs. The frame-time and callback-time percentiles are calculated within each run before taking the median across runs.

| Metric | Before | After |
| --- | ---: | ---: |
| Ready to start | 5.01 s | 4.78 s |
| Menu image decoded | 7.70 s | 6.68 s |
| Phaser FPS | 20.5 | 21.2 |
| Frame interval p50 | 50.0 ms | 50.0 ms |
| Frame interval p95 | 66.7 ms | 83.4 ms |
| Frame callback CPU p50 | 20.7 ms | 20.8 ms |
| Frame callback CPU p95 | 35.7 ms | 40.1 ms |

Readiness improved in four of five pairs. The median fell 4.6%. The menu image decoded faster in all five pairs and its median fell 13.3%. Phaser averaged 16.4–24.4 FPS across the baseline runs and 15.0–28.9 FPS across the new runs. The median callback cost exceeded the 16.7 ms budget for 60 FPS in both builds. FPS and tail-time results varied across pairs, so these runs establish a startup improvement and leave the effect on frame timing inconclusive.

## Known limitations

- Frame rate varied on the software Canvas renderer. Performance on a hardware-accelerated browser or a physical phone remains unmeasured.
- Mobile input used Chromium touch emulation. The axe scan and focus checks cover the tested states. Screen-reader announcements and physical iOS and Android interaction remain open.
- The production build still reports the lazy Phaser chunk size warning.

## Short explanation for my teacher

> I automated the driving, lap and account checks, then completed a full race in Chromium. I compared the two production builds under the same simulated network, and smaller images and a smaller Phaser bundle cut the median time until the menu image was ready by about a second. Frame timing varied between runs. I tested database permissions in a disposable Supabase database.

## Race completion follow-up

**Start race** starts the clock and all three computer drivers, even with no player input. The clock and simulation advance during play and freeze on pause. Every driver needs the three checkpoints in order and a valid finish-line crossing.

- A player who stays stopped for 10 continuous seconds after the last AI finishes gets a DNF. Movement resets that grace period.
- A player can keep driving after the other three finish. At 90 seconds of unpaused game time, anyone still on track is classified DNF. The race ends sooner if all four finish or the player's idle grace expires.
- The results screen lists valid finishers in crossing order, followed by DNFs in checkpoint and track-progress order. Finished cars clear the track. A valid player finish queues the crossing time immediately, so restarting while the AI finish preserves the result.
- A registered player's valid finish can be saved from any position. DNF shows “No race time was saved.” The existing retry handles valid results, and personal bests still come from the fastest saved time.

To reproduce, click **Start race** and leave the tab in the foreground without driving or pausing. The AI complete their laps and the race ends in **Did Not Finish (DNF)** ten game-clock seconds after the last AI crosses. The first three rows show **Finished**, the player row shows **DNF**, and the winner is named above the standings. For a fourth-place finish, accelerate while the grace window is still open and complete the lap before the 90-second cutoff.

The earlier benchmark figures on this page describe the startup changes. This follow-up uses the existing renderer and loading path.

### Follow-up checks

- TypeScript and the production build passed. Vite still reports the Phaser chunk size warning.
- `npm test` passed 28 unit tests. The cutoff and finish-line timing checks use deterministic simulation steps.
- All seven Chromium scenarios passed across the final run and targeted rerun. The full run logged a game-start timeout in the guest case and exposed a replay assertion that expected the clock to stay at exactly zero. Both scenarios passed on rerun after the replay assertion was updated.
- `npm run test:db` passed all 155 Supabase assertions in a disposable database.

## Lighthouse optimization

The optimization brief uses Issue #17 as its reference. [GitHub Issue #17](https://github.com/AbrahamTad/turborace/issues/17) is the original documentation and hand-in issue. The performance comparison starts at commit `c1b8cd2`.

### Method

Use the production build and verify that the strict preview on port 4180 serves TurboRace. The measurements use Lighthouse 13.3.0 with Playwright's Chromium 161.0.8219.4 and Lighthouse's built-in mobile and desktop simulated throttling in headless mode. Each median uses three cold Navigation runs per device and build. Timespan covers starting and driving a race. Snapshot inspects the results after a valid keyboard finish. [Lighthouse modes](https://developer.chrome.com/docs/devtools/lighthouse)

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4180 --strictPort
```

With `CHROME_PATH` set to the Chromium executable, run the following in a separate terminal for each build. Use `STAGE=before` for the baseline and `STAGE=after` for the optimized build.

```sh
STAGE=after
mkdir -p "lighthouse-reports/$STAGE"
for run in 1 2 3; do
  npx --yes lighthouse@13.3.0 http://127.0.0.1:4180/ --chrome-flags="--headless --no-sandbox" \
    --output=json --output=html --output-path="lighthouse-reports/$STAGE/mobile-$run" --save-assets
  npx --yes lighthouse@13.3.0 http://127.0.0.1:4180/ --preset=desktop --chrome-flags="--headless --no-sandbox" \
    --output=json --output=html --output-path="lighthouse-reports/$STAGE/desktop-$run" --save-assets
done
```

The local `lighthouse-reports/` directory holds the reports, Treemap data, traces and network evidence. The HTML reports open directly in a browser. The JSON reports include `script-treemap-data` and the audit metrics. Authorization and cookie headers and credential strings are redacted in the saved evidence.

### Root causes and changes

| Evidence | Change |
| --- | --- |
| The first menu appeared only after Phaser loaded, decoded textures and initialized the scene. The baseline desktop Treemap attributed about 761 kB of unused JavaScript to the 1.10 MB game chunk and 319 kB to the entry chunk. A baseline mobile trace attributed about 6.6 s of script execution to the Phaser chunk. | `GameCanvas.tsx` and `RacingScene.ts` move the start transition to the menu action. The app renders the menu immediately and starts Phaser after activation. `raceAssets.ts`, `createGame.ts`, `raceImages.ts` and `roadside.ts` load track textures alongside the engine after activation. Playback and replay share the live scene. |
| The 1.44 MB menu image was discovered after the scene was ready. The mobile audit estimated about 1,343 KiB in image-delivery savings. | `RaceScreen.tsx`, `race.ts`, `index.html` and `public/assets/` use width variants, a responsive preload, high priority for the menu image and lazy loading for results art and thumbnails. The three active road backgrounds now serve cropped scenery strips. |
| Account code, Supabase SDK and admin styles shared the public entry bundle. | `App.tsx`, `auth/`, `Leaderboard.tsx`, `useRaceResultSaving.ts`, `AdminPage.tsx` and `vite.config.ts` keep the admin chunk out of the public homepage and let the configured SDK load after the first render. Race ownership still waits for the account session. |
| The initial document was empty, the styles also contained admin UI, and Fontsource bundled WOFF fallback files. | `index.html` and `account.css` show the site brand before React loads. `main.tsx`, `fonts.css` and `styles.css` retain the existing typefaces and layout using the existing Latin WOFF2 assets. |
| A favicon 404 failed Best Practices. A missing meta description and an HTML response at `/robots.txt` failed SEO. | `index.html`, `admin/index.html`, `public/favicon.ico` and `public/robots.txt` add public descriptions, Open Graph title and description, a real robots file and a static `noindex` admin entry. A client-side tag covers direct admin URLs handled by an SPA fallback. |
| Gameplay startup and homepage rendering were measured as one event. | `scripts/benchmark-race.mjs` reports menu readiness, image decoding, click-to-track delay and navigation-to-track delay alongside gameplay frame timing. `tests/browser/` covers the deferred game, keyboard recovery, authentication and admin denial. |
| Hand-in material needed updated evidence. | `README.md`, the exam report, requirements checklist and accessibility audit link the verified measurements and limitations. `.gitignore` keeps raw browser evidence local. |

### Navigation results

| Measure | Mobile before | Mobile after | Desktop before | Desktop after | Target |
| --- | ---: | ---: | ---: | ---: | ---: |
| Performance | 42 | **97** | 57 | **100** | ≥90 |
| Accessibility | 100 | **100** | 100 | **100** | 100 |
| Best Practices | 96 | **100** | 96 | **100** | 100 |
| SEO | 83 | **100** | 83 | **100** | 100 |
| First Contentful Paint | 1.77 s | **1.47 s** | 0.41 s | **0.36 s** | ≤1.8 s |
| Largest Contentful Paint | 22.47 s | **2.26 s** | 3.87 s | **0.61 s** | ≤2.5 s |
| Total Blocking Time | 3,008 ms | **131 ms** | 524 ms | **0 ms** | ≤200 ms |
| Cumulative Layout Shift | 0.011 | **0.011** | 0.005 | **<0.001** | ≤0.1 |
| Speed Index | 4.40 s | **1.47 s** | 1.26 s | **0.39 s** | — |

The brief's earlier Performance scores were 39 mobile and 49 desktop. The table uses the reproduced baseline from the same Lighthouse version and browser as the optimized runs. Optimized mobile Performance ranged from 95 to 97 and LCP ranged from 2.26 to 2.67 seconds. The mobile LCP target was met at the median. Navigation gives lab measurements of LCP and CLS. It cannot provide field INP.

Lighthouse identified the hero as LCP and verified both early discovery and high fetch priority. The cold mobile request used the 864 px variant and the desktop request used the 1,152 px variant. The trace showed one hero request and zero Phaser, track texture or Admin UI requests on the initial homepage. The guest leaderboard used one RPC with its browser CORS preflight. The simulated mobile render-blocking CSS estimate was 150 ms in both builds. The desktop audit cleared. Image-delivery estimates fell from about 1,343 to 26 KiB on mobile and from 1,300 to 23 KiB on desktop. The chosen compression retains detail in the painted scenery.

### Asset sizes

Vite reports decimal kB. Homepage JavaScript totals include all initial requests with local Supabase enabled. Texture sizes are file bytes before transport compression. The menu source was a lossless WebP. The new width variants use high-quality lossy WebP and preserve the original crop and aspect ratio. The three cropped road backgrounds serve the existing horizon blend. Transparent vehicle and roadside artwork keeps its original alpha.

| Asset | Before | After |
| --- | ---: | ---: |
| Hero selected by Lighthouse mobile | 1,435.78 kB | 85.47 kB |
| Hero selected by Lighthouse desktop | 1,435.78 kB | 127.87 kB |
| First-race textures | 1,869.39 kB | 1,308.38 kB |
| Entry JavaScript | 484.55 kB (138.56 kB gzip) | 256.37 kB (80.41 kB gzip) |
| JavaScript requested by configured homepage | 1,588.18 kB | 475.26 kB |
| Phaser and game JavaScript | 1,103.62 kB (293.26 kB gzip) | 1,103.53 kB (293.28 kB gzip) |
| Main stylesheet | 19.60 kB (4.84 kB gzip) | 15.13 kB (3.97 kB gzip) |
| Full production directory | 5,593.31 kB | 4,030.96 kB |

The public entry shrank 47%. The configured homepage requests 70% less JavaScript and transfers about 301 kB in the representative mobile run, down from 3.82 MB. The optional WOFF files accounted for 80.77 kB in the baseline build. Chromium selected WOFF2 in both builds. Vite tree-shakes the ES modules and loads the prebundled Phaser Arcade distribution as a unit. The split build contains 1,590.60 kB of total JavaScript versus 1,588.18 kB in the baseline. The 1.10 MB Phaser payload still triggers Vite's normal size warning and is fetched on the first Start race action.

### Gameplay trace and visual comparison

The optimized-build Timespan captured a cold Start race action and six seconds of keyboard driving in Chromium's software Canvas renderer. It reported 170 ms lab interaction latency, 690 ms total blocking time and CLS below 0.001. Its two longest tasks were 482 ms and 246 ms, both attributed to the game chunk near startup. The trace also recorded two later game tasks over 50 ms. The Navigation targets measure the public menu and the Timespan exposes the remaining cost of the first race.

The results Snapshot reported 100 for Accessibility, Best Practices and SEO. Its Performance category consists of zero-weight diagnostics. The snapshot followed a valid keyboard finish and showed the focused results heading and four drivers with artwork. The browser recorded successful leaderboard requests and zero page errors. The track textures each returned one full response on the first race, with later conditional requests for reused standings artwork.

I compared the before-and-after menu at 1280 × 800, 390 × 844 and 844 × 390. The hero, intro and action boxes matched at all three sizes. The optimized artwork preserved the framing and the pages fit each viewport. The lowest sampled contrast behind the menu heading was 7.41:1 and behind the description was 10.24:1 across those sizes. Screenshots, network data and the flow report are saved under `lighthouse-reports/`.

### Paired race benchmark

Three cold pairs per renderer compared the baseline on port 4181 against the optimized preview on port 4180. The order alternated. Chromium used a 1280 × 800 viewport, disabled the HTTP cache and simulated 40 ms latency with 10 Mbps down and 5 Mbps up. The script activates Start race once the menu image decodes, then samples eight seconds of Phaser frames after the car reaches 25 km/h. The WebGL context reported the SwiftShader software renderer.

| Median | Canvas before | Canvas after | WebGL before | WebGL after |
| --- | ---: | ---: | ---: | ---: |
| Navigation to start button | 3.52 s | 0.43 s | 5.02 s | 0.45 s |
| Navigation to decoded menu image | 5.32 s | 0.75 s | 6.64 s | 0.77 s |
| Navigation to playable track | 5.62 s | 3.15 s | 6.81 s | 4.22 s |
| First Start race activation to playable track | 27 ms | 2.29 s | 49 ms | 3.35 s |
| Gameplay FPS | 31.9 | 32.7 | 8.6 | 8.6 |
| Frame interval p95 | 50.0 ms | 50.0 ms | 150.0 ms | 133.4 ms |

The full path from navigation to play was 44% faster in Canvas and 38% faster in software WebGL. The first activation takes longer because it now owns the cold engine and texture load. Restart and replay use the already loaded scene. The sample shows similar steady driving FPS, with substantially lower absolute FPS in software WebGL. Hardware performance and physical-device input latency remain unverified.

### Verification and acceptance

| Check | Result |
| --- | --- |
| TypeScript and production Vite build | Passed. Vite reports the Phaser chunk warning. |
| Vitest | 28 tests passed across five files. Coverage includes collisions, traffic, timing, checkpoint and DNF rules, result eligibility and shared state. |
| Playwright Chromium | Nine tests passed in one run. Coverage includes keyboard navigation, mouse and multitouch, portrait and landscape, finish and restart, engine-load recovery, save retry and personal best, profile and settings, account login and logout, admin denial and axe. |
| Supabase pgTAP | 155 assertions passed across four suites in a disposable database. |
| Browser with a disposable Supabase stack | Signup, email confirmation in Mailpit, login and logout, profile and settings across reload, a saved keyboard finish, public ranking, personal best across reload and Player denial on the admin URL all passed. |
| Guest-only production build on a subpath | Guest driving and responsive artwork worked without Supabase. The admin HTML served `noindex` and displayed account unavailability. |
| `npm audit` | Zero reported dependency vulnerabilities. |
| ESLint and Cypress | The repository has no configuration or scripts for these checks. |

The score and lab-metric targets pass at the requested medians on both devices. Authentication and data access were tested with the app, actual Supabase services and database policies. The local HTTP loopback passed Lighthouse's browser audits. Public HTTPS, production headers and the deployed origin's crawler behavior are outside this local result. The public homepage has a title, description, English language, viewport and Open Graph title and description. The admin path's HTML has `noindex`, and the account forms are dialogs. A production canonical URL, absolute Open Graph image URL and sitemap depend on having a verified public origin. A host that serves the application under a subpath controls the origin-level `robots.txt`.

The `road-right-alt.webp` and `road-scurve.webp` source variants remain in the asset directory and did not appear in the network trace. The larger active roadside cutouts retain their transparent edges. Full WCAG 2.2 AA verification, screen-reader use, physical-device testing and production verification remain open. The repository has reproducible local audits. A Lighthouse CI gate and its thresholds can be evaluated against the eventual deployment workflow. [Accessibility checks and limitations](accessibility-audit.md#lighthouse-and-wcag-22-follow-up)

Suggested commit message

```text
perf: defer Phaser startup and optimize the race menu
```
