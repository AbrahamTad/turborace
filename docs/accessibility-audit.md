# TurboRace accessibility audit

The audit covers WCAG 2.1 levels A and AA. It used WebAIM WAVE and axe-core in Chromium, plus browser checks that sent real keyboard input to the game. [Issue #14](https://github.com/AbrahamTad/turborace/issues/14), [WCAG 2.1 standard](https://www.w3.org/TR/WCAG21/)

## What changed

| Screen | Checks and fixes |
| --- | --- |
| Main menu | Added a skip link so keyboard users can jump straight to the game. Loading the game leaves focus where the user put it. The account button’s spoken name includes the visible player name. |
| Race and pause | Checked the keyboard controls and focus when pausing and resuming. The Gas button’s spoken name includes “Gas”. Keyboard instructions are available with each control preference. Checkpoint and crash messages use live regions so they can be announced without moving focus. The timers have more room on narrow landscape screens. |
| Results and leaderboard | Focus moves to the result heading when the race ends. The standings use the text “(you)” to identify the player. Retrying a failed save moves focus to the save message. The leaderboard names the winner of the latest race and shows one fastest saved run per account in its public rankings. |
| Account | Checked login, registration, profile and settings dialogs. Closing a dialog returns focus to the button that opened it when the button is still present. An invalid display name gets focus and has its error linked to the field. Submit buttons keep focus while saving. The registration form explains the password length. |
| Admin Dashboard | Checked the search, account details and confirmation dialogs. Role changes start with an explicit button press. Confirmation dialogs describe the account and action, start on Cancel and keep the existing confirmation requirements. Cancelling returns focus to the action button. Search results and updates have text feedback. |

The fixes cover keyboard operation and focus order (2.1.1, 2.4.3, 2.4.7), skipping repeated navigation (2.4.1), page titles (2.4.2), contrast and reflow (1.4.1, 1.4.10, 1.4.11), visible labels in spoken names (2.5.3), form feedback (3.3.1, 3.3.2) and status messages (4.1.3).

## Manual check

1. Reload the game. Press **Tab**, then **Enter** on **Skip to main content**. Press **Tab** to reach **Start race**.
2. Start the race with **Enter**. Use **↑** to accelerate, **←** and **→** to steer, and **↓** to brake. Press **Esc** to pause and **Enter** to resume. Complete the three checkpoints and cross the finish line. Check that focus moves to the result heading and that the winner is named near the leaderboard.
3. In **My Profile**, enter a display name longer than 40 characters and save. Check that focus goes back to the field and the message explains how to fix it. Press **Esc** and check that focus returns to the account button.
4. In the **Admin Dashboard** on a test account, open a player’s details and open a confirmation. Check that focus starts on **Cancel**. Press **Esc** to leave the confirmation.
5. Increase browser zoom to **200%** and **400%** or use a narrow browser window. Check that the text and controls stay readable and that you can scroll down to reach them.

## Test results

- WAVE 3.3.4 and axe-core 4.14.1 scanned ten states. These were the menu with a populated leaderboard, registration, login with an error, profile with a validation error, settings, the running HUD, pause, results with a leaderboard, the Admin Dashboard and an Admin confirmation. WAVE reported zero errors and zero contrast errors on these states. Axe reported zero WCAG 2.1 A/AA rule violations. [WAVE browser extension](https://wave.webaim.org/extension/)
- Playwright completed a full Phaser lap with keyboard input, including a pause and resume. It checked the checkpoint text, finish focus, standings and saved result. A separate check forced save and leaderboard errors and verified the save retry and focus recovery.
- Chromium passed browser zoom at 200% and 400% on the menu and Admin Dashboard. The checks also covered an emulated 2× page scale, reflow at 320, 400 and 640 CSS pixels, and the HUD in short landscape layouts. The menu and HUD accommodated increased text spacing.
- Text over the menu and results images was sampled at four widths. The lowest sampled text contrast was 4.7:1. The updated control border measured at least 4.77:1 against the sampled dark surrounding colors, above the 3:1 requirement.
- All 155 database test assertions passed in a separate temporary database with the project migrations.
- Browser tests used fictional responses for Supabase. The database tests exercised the actual SQL for saved results, account settings and Admin permissions and actions.
- The browser also verified login error feedback, saving and clearing a profile name, saving and resetting settings, Admin search and retry, confirmation and cancellation, role changes, restriction, clearing results and deleting a fictional account.

## Checks still open

- Chromium’s accessibility tree was inspected for names, descriptions, headings and status messages. Audible announcements and reading order still need a session with a screen reader such as NVDA or VoiceOver.
- Zoom and narrow layouts were exercised in Chromium. Pinch gestures and screen-reader navigation still need checks on physical iOS and Android devices.
- The Phaser track is visual. The audit checked keyboard driving and the HTML HUD around it. Driving without sight and formal flash-threshold testing of the canvas remain unverified.
- An automated scan covers the state open at the time. This audit records the checks performed and leaves full WCAG conformance unverified.

## Later checks

- The local homepage scored 100 for Accessibility in Lighthouse on both mobile and desktop. [Results](testing-performance.md#lighthouse)
- Axe also checked WCAG 2.2 A and AA rules on the menu and HUD and found no violations.
- If the game fails to load, keyboard focus moves to the **Reload game** button.
- The touch buttons in the race are at least 48 CSS pixels tall.

These checks do not prove full WCAG conformance.
