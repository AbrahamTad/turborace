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
