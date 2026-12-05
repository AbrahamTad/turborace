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

Open the address printed by Vite to drive. Use **↑** to accelerate, **↓** to brake, and **←** and **→** to steer. The car slows down off the road. Cross all three blue checkpoints in order and drive forward over the checkered finish line to count a lap.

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
