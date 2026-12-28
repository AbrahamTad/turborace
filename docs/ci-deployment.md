# TurboRace checks and deployment

## What GitHub checks

Open the **Checks** tab on a pull request into `main`. Every new commit starts another run. Pushes to `main` run the same checks, and **Actions → TurboRace CI → Run workflow** can start a fresh run. The `publish_pages` input defaults to off.

- **TypeScript, unit tests and build** installs the exact dependencies from the lockfile with `npm ci`, checks TypeScript, runs the Vitest suite and builds the game with Vite. The build checks use fictional values to confirm that an extra Supabase variable stays out of the bundle and that a private key in the public key field is rejected without printing its value.
- **Chromium browser tests** opens the built game under `/turborace/`, the path GitHub Pages will use. Playwright drives a race, checks DNF and replay, saves results against a mock API, exercises the controls and account screens, and checks the Admin route and signup redirect.
- **Supabase permission tests** starts a temporary database on the runner and applies the Supabase Auth schema and the project's migrations. The SQL tests check row-level security, account roles, moderation and leaderboard access. The temporary database has its own storage and is removed when the tests finish. The runner reuses cached images or pulls the same pinned Supabase image digests from GitHub Container Registry, public ECR or Docker Hub.
- **Release gate** waits for those three jobs. A failing check skips the gate and both Pages jobs. On pull requests and pushes to `main`, the gate reports the test result and the Pages jobs are skipped. A manual run on `main` can build a Pages artifact only when `publish_pages` is selected and the repository variable `ENABLE_PAGES_DEPLOYMENT` is `true`. Only the publishing job has Pages and OIDC write permissions.

Click the failed job to see which step failed. Push a fix and check the new run.

## Preview the Pages build locally

```sh
npm ci
npm run build:pages
npm run preview -- --base /turborace/
```

Open `http://localhost:4173/turborace/`. Start a race and check that the track loads. Open `http://localhost:4173/turborace/admin/` directly to check the Admin route. The regular `npm run dev` command still serves the game at the root path. To run the browser checks yourself, first run `npx playwright install chromium`, then `npm run test:browser`. Run `npm run test:db` with Docker running for the permission checks.

## Hosted Supabase setup after approval

The local Supabase project serves development data and uses Mailpit for confirmation emails. A hosted project has its own accounts, settings, race times and migration history. Use a fresh hosted project and keep `.env.local` pointed at the local stack for everyday development.

1. Create the approved hosted project. Apply migrations from the reviewed `main` checkout. Confirm the hosted project reference before linking, then review the dry run before applying pending migrations.

   ```sh
   npx supabase@3.5.0 login
   npx supabase@3.5.0 link --project-ref YOUR_HOSTED_PROJECT_REF
   npx supabase@3.5.0 db push --remote --dry-run
   npx supabase@3.5.0 db push --remote
   ```

   The workflow never connects to the hosted database to apply migrations. For later releases, apply reviewed, compatible migrations before publishing the frontend that uses them. The commands above target the linked hosted project. [Supabase CLI reference](https://supabase.com/docs/reference/cli/introduction#supabase-db-push)

2. In hosted **Authentication → URL Configuration**, set the **Site URL** to `https://abrahamtad.github.io/turborace/` and add that exact URL to **Redirect URLs**. Keep email signup and confirmation enabled. The confirmation link should land back at the game path. To send confirmation emails to players outside the project team, configure an approved SMTP provider. [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
3. Keep the Supabase access token, database password, secret key and legacy `service_role` key in private storage. Use the hosted project URL and `sb_publishable_` key for the frontend. The browser can read both, and Supabase's database permissions control what each account can do.

## First public release after approval

GitHub Pages is the simplest fit for this public repository. React, Vite and Phaser produce static files in `dist/`, and GitHub can serve them without a game server. Supabase serves accounts and data separately. [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

1. After PR review and approval to publish, open **Settings → Pages** and select **GitHub Actions** as the source. Restrict the `github-pages` environment to `main` and configure a required reviewer if a separate approval is needed for each release. [GitHub environment protection rules](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
2. Under **Settings → Secrets and variables → Actions → Secrets**, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the hosted project's public values. GitHub masks these inputs in its logs. Both values are visible in the published frontend.
3. Set the repository variable `ENABLE_PAGES_DEPLOYMENT` to `true` after publication is approved. Run **TurboRace CI** from `main` with **Publish the checked main commit to GitHub Pages** selected. Repeat the manual dispatch for each approved release. Clear the variable to turn off publishing.
4. Open the published URL from the deployment job. Start a guest race and check that the assets load. Create a test account, follow the confirmation email back to the game, sign in, finish a race and check the saved result and public leaderboard. Open the Admin URL with a regular player and check that access is denied. Verify authorized access separately with a verified Admin or Owner. [Admin guide](admin.md)

### Short explanation for my teacher

> Every pull request runs checks on GitHub. They check the TypeScript, run the tests, build the game, drive it in Chromium and check who can read or change data in a temporary Supabase database. A failed check blocks publishing. Publishing requires an enabled release gate, a manual release request on main and passing checks. The live game uses a separate hosted Supabase project.
