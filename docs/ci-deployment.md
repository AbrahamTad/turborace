# CI and deployment

GitHub Actions runs the workflow in [ci.yml](../.github/workflows/ci.yml) on every pull request to `main` and every push to `main`.

| Job | What it does |
| --- | --- |
| TypeScript, unit tests and build | Checks the code, builds the game and confirms that private keys are rejected |
| Chromium browser tests | Plays races and tests accounts under `/turborace/`, the same path as GitHub Pages |
| Supabase permission tests | Runs the migrations and access tests in a temporary database |
| Build and publish to GitHub Pages | Runs after a push to `main` when the three jobs above have passed |

If a check fails, nothing is published.

## Preview the Pages build

```sh
npm run build:pages
npm run preview -- --base /turborace/
```

Open `http://localhost:4173/turborace/` and `http://localhost:4173/turborace/admin/`.

## Set up publishing once

Publishing is off until these steps are done.

1. Create a hosted Supabase project and apply the migrations. See [Hosted database](../README.md#hosted-database).
2. In Supabase, open **Authentication → URL Configuration**. Set the Site URL to `https://abrahamtad.github.io/turborace/` and add the same address to Redirect URLs. Supabase's built-in email service is limited, so real players need a [custom SMTP service](https://supabase.com/docs/guides/auth/auth-smtp).
3. In GitHub, open **Settings → Pages** and choose **GitHub Actions** as the source.
4. Under **Settings → Secrets and variables → Actions**, add the secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both values are public in the finished site. Never use a secret or `service_role` key.
5. In the same place, add the variable `ENABLE_PAGES_DEPLOYMENT` with the value `true`.

After that, every push to `main` that passes the checks is published. Apply new database migrations before merging code that needs them. The workflow does not change the database.

## Check the published site

- Finish a race as a guest.
- Create an account, confirm the email, log in and save a race.
- Reload and check the leaderboard.
- Open `/turborace/admin/` as a regular player and check that access is denied.
