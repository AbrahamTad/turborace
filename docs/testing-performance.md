# Testing and performance

## Test commands

Run `npm ci` first. The browser tests need Chromium (`npx playwright install chromium`) and the database tests need Docker.

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm test` | Driving, checkpoints, laps, finish order, computer drivers, crashes and shared state |
| `npm run test:browser` | A production build in Chromium: full races, saving, profile, settings, login, mouse, touch, layout and accessibility rules |
| `npm run test:db` | The real migrations, access rules and database functions in a temporary database |
| `npm run build` | Production build |

The browser tests use a fictional account and fake Supabase responses. The database tests run the real SQL.

## Test results

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed |
| Unit tests | 30 passed |
| Chromium tests | 12 passed |
| Database checks | 155 passed |

The build shows a size warning for Phaser. See [known limitations](#known-limitations).

## Race rules

- **Start race** starts the clock and the three computer drivers. Pause stops both.
- A lap counts when a driver passes all three checkpoints in order and then crosses the finish line.
- After the last computer driver finishes, a player who stands still for 10 seconds gets **Did Not Finish (DNF)**. Moving resets the 10 seconds.
- Everyone still on the track after 90 seconds gets a DNF.
- A signed-in player can save a valid finish from any position. A DNF is not saved.

To see a DNF, click **Start race** and wait without driving.

## Lighthouse

Lighthouse 13.3.0 tested the local production build in Chromium. Each value is the median of three runs with an empty cache.

| Measure | Mobile before | Mobile after | Desktop before | Desktop after |
| --- | ---: | ---: | ---: | ---: |
| Performance | 42 | **97** | 57 | **100** |
| Accessibility | 100 | **100** | 100 | **100** |
| Best Practices | 96 | **100** | 96 | **100** |
| SEO | 83 | **100** | 83 | **100** |
| Largest Contentful Paint | 22.47 s | **2.26 s** | 3.87 s | **0.61 s** |
| Total Blocking Time | 3,008 ms | **131 ms** | 524 ms | **0 ms** |
| Cumulative Layout Shift | 0.011 | **0.011** | 0.005 | **<0.001** |

"Before" is commit `c1b8cd2`. What made the difference:

- Phaser and the track images load when the player starts a race. Before, they had to load before the menu was shown.
- The menu image comes in five sizes, so the browser can pick a suitable one. The mobile image went from 1,436 kB to 85 kB.
- The Admin Dashboard and the Supabase library are in separate files.
- The page has a description, a favicon and a `robots.txt`. The admin page has `noindex`.

To run a test yourself:

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4180 --strictPort
```

Then, in another terminal:

```sh
npx lighthouse@13.3.0 http://127.0.0.1:4180/ --view
npx lighthouse@13.3.0 http://127.0.0.1:4180/ --preset=desktop --view
```

## Race benchmark

`npm run bench:race -- <old URL> <new URL>` compares two running builds. It uses a simulated 10 Mbps connection, waits for the menu image and then measures eight seconds of driving. These are medians of three runs per build with Phaser's Canvas renderer.

| Measure | Before | After |
| --- | ---: | ---: |
| Page load to start button | 3.52 s | 0.43 s |
| Page load to playable track | 5.62 s | 3.15 s |
| Start button to playable track, first race | 27 ms | 2.29 s |
| Frames per second | 31.9 | 32.7 |

The menu is ready much sooner, but the first race now has a short loading time. **Play again** uses the game that is already loaded. The frame rate is about the same.

An earlier round of work in [PR #41](https://github.com/AbrahamTad/turborace/pull/41) made the images smaller and switched to a smaller version of Phaser.

## Known limitations

- Phaser is 1.10 MB, so Vite shows a size warning. It is downloaded when the first race starts.
- Performance has not been measured on a physical phone or with hardware graphics.
- Touch was tested with Chromium's phone emulation.
- The measurements are from a local build. The published site has not been measured.
