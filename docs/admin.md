# TurboRace Admin dashboard

Open `/admin` to sign in with your existing TurboRace account. On a static host, configure the site to serve `index.html` for direct visits to `/admin`. Vite already does this locally.

## Permissions

| Action | Guest | Player | Admin |
| --- | --- | --- | --- |
| Race locally | Yes | Yes | Yes |
| Read own profile, settings and results with an active session | | Yes | Yes |
| Edit own display name and settings | | Yes | Yes |
| Find registered accounts and view profiles and account status | | | Yes |
| Restrict or unrestrict Player accounts | | | Yes |
| Permanently delete accounts and associated game data | | | Yes, with confirmation and Admin safeguards |
| Grant Admin membership | | | Supabase project operator via SQL Editor |

Supabase Auth stores registered users. The private `admin_users` table grants Admin membership. A registered account without membership is a Player. The dashboard signs in through Supabase Auth and uses the existing publishable key.

Supabase’s Data API validates the access token. The PostgreSQL functions behind `admin_list_players` and `admin_manage_player` check the live session and verified Admin membership on each call. The functions return only the account fields needed for moderation. The original owner-only RLS policies still apply to normal access to game data, including for Admins. [Supabase database functions](https://supabase.com/docs/guides/database/functions), [Supabase Auth sessions](https://supabase.com/docs/guides/auth/sessions)

## Apply the Admin migration to an existing local database

From the checkout that contains the Admin migration, with your local Supabase stack already running, inspect the migration history and preview the changes.

```sh
npx supabase@3.5.0 migration list --local
npx supabase@3.5.0 db push --local --dry-run
```

If the preview lists only `20261215000000_add_admin_dashboard.sql`, apply it and check the migration history again.

```sh
npx supabase@3.5.0 db push --local
npx supabase@3.5.0 migration list --local
```

The migration keeps the existing Auth users and game records. Admin membership starts empty.

## Promote your verified account

1. Apply the Admin migration to the intended Supabase project. For local testing, start a disposable local Supabase instance.
2. Sign up through TurboRace and verify your email.
3. In the intended project's Supabase Dashboard, open **Authentication → Users**. Find your account, verify the email and copy the user's UUID.
4. Open **SQL Editor** in the same project. Replace `PASTE_VERIFIED_USER_UUID_HERE` with that UUID and run the statement. A returned UUID confirms the promotion. An empty result means the account did not qualify or already has Admin membership.

   ```sql
   with promoted as (
     insert into private.admin_users (user_id)
     select id
     from auth.users
     where id = 'PASTE_VERIFIED_USER_UUID_HERE'::uuid
       and email_confirmed_at is not null
       and is_anonymous is not true
       and deleted_at is null
       and (banned_until is null or banned_until <= now())
     on conflict (user_id) do nothing
     returning user_id
   )
   insert into private.admin_audit_log (target_user_id, action)
   select user_id, 'promote' from promoted
   returning target_user_id;
   ```

5. Visit `/admin` and sign in. If you already had the page open, reload it to check your new permissions.

## Account moderation

Search by email, display name or user ID. Open a row to see the account details and available actions.

- **Restrict account** blocks account sign-in and revokes existing sessions. TurboRace is still playable locally as a guest. Unrestricting allows a fresh sign-in.
- **Delete account** requires typing `DELETE`, which the database verifies before deleting anything. It permanently removes the Auth user, profile, settings and race results. An Admin cannot delete their own account, and the database prevents deleting the last active Admin.
- Successful promotions, restrictions, unrestrictions and deletions are recorded in `private.admin_audit_log`. A project operator can review the entries in SQL Editor. Promotion via SQL Editor has a null actor ID. Dashboard mutations record the acting Admin's UUID. The log retains actor and target IDs after account deletion.

```sql
select created_at, actor_user_id, target_user_id, action
from private.admin_audit_log
order by id desc
limit 100;
```

## Verification and extensions

Run `npm run typecheck`, `npm run build` and `npx supabase@3.5.0 test db` with a local Supabase instance. The database tests run in transactions and roll back their fixtures. For browser verification, use a disposable local project, promote a verified test account and create a second test player to restrict, unrestrict and delete. Use the racing page to check player sign-in, the HUD and keyboard input.

The route shell is in `src/admin/AdminPage.tsx` and player moderation is its own module. Future game settings and leaderboard screens can live alongside it and use their own server-side functions with the same Admin check.
