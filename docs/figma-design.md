# TurboRace UI plan

Make it easy to start a short race, read the race information and find saved results.

[Figma wireframes](https://www.figma.com/design/ombeaB901Db5Ra2TOtM3Uf) · [Interactive prototype](https://www.figma.com/proto/ombeaB901Db5Ra2TOtM3Uf/TurboRace-UI-and-Prototype?node-id=3-22&starting-point-node-id=3%3A22)

| Screen | What it shows |
| --- | --- |
| Main Menu | Start race, leaderboard, profile and settings |
| Racing | Track, speed, lap count, position, timer and pause |
| Pause | Resume, restart and return to menu |
| Results | Finish position, total time, race again and leaderboard |
| Leaderboard | Rank, player and best time |
| Login | Email, password and a clear error message if sign-in fails |
| Profile | Display name, personal best, edit profile and sign out |
| Settings | Control hints, sound and reduced motion |

## Layout and controls

- **Desktop (1440 × 900)** — keep the track wide with the race information along the top.
- **Mobile portrait (390 × 844)** — stack menus and forms, with touch controls below the track.
- **Mobile landscape (844 × 390)** — keep the track centered with steering on the left and pedals on the right. Keep portrait play available.
- **Theme** — use a dark navy base, neon blue for primary actions and purple for accents. Keep labels bright and easy to read.
- **Keyboard** — Arrow keys steer, accelerate and brake. Escape pauses or resumes.
- **Mouse** — move left or right to steer, hold the on-screen accelerator or brake, and click Pause. Release or cancel the input to stop it.
- **Touch** — hold the left/right steering and accelerator/brake buttons. Tap Pause.

## Accessibility

Aim for [WCAG 2.1 AA](https://www.w3.org/TR/WCAG21/). Use at least 4.5:1 contrast for normal text and 3:1 for large text and essential control outlines. Give controls clear labels, visible keyboard focus and a logical tab order. Use text as well as color for states, and make touch controls at least 44 × 44 px. Check that the menus reflow without horizontal scrolling and that keyboard users can enter and leave the race. Check the React pages with WAVE and test the Phaser race controls and HUD by hand.

## Prototype checklist

Choose the Desktop race, Mobile race or Landscape gameplay flow in Figma. Use **Finish demo** to jump to Results. Driving and sign-in use sample screens.

- [ ] Try Start race → Pause → Resume → Finish → Results → Race again.
- [ ] Open the leaderboard, sign in, view the profile and return to the menu.
- [ ] Open Settings and check desktop, mobile portrait and landscape controls.
- [ ] Review contrast, focus order and touch spacing. Record feedback before coding.
