# TurboRace account administration

Open the account menu in the top-right corner to log in, create an account, edit your display name, or save your settings. Signed-in Admins and the Owner can open **Admin Dashboard** from the menu. The direct route is `/admin`. Configure a static host to serve `index.html` for direct visits to that route. Vite does this locally.

## Permissions

| Action | Player | Admin | Owner |
| --- | --- | --- | --- |
| Race and access own profile and settings | Yes | Yes | Yes |
| Search and filter registered accounts | | Yes | Yes |
| Restrict, unrestrict, clear results or delete Player accounts | | Yes | Yes |
| Moderate or delete Admin accounts | | | Yes |
| Promote verified, unrestricted Players or demote Admins | | | Yes |
| Review role changes and moderation history | | | Yes |

Existing Admins retain their roles after the migration. Supabase checks the current database role and live Auth session on every privileged request. Demotion removes Admin permissions from existing sessions immediately and leaves the account signed in as a Player. Restriction revokes Auth sessions. Unrestricting permits a fresh sign-in.

The dashboard requires explicit confirmation for role changes, result removal, and deletion. Deletion permanently removes the Auth user and associated game data. Audit records keep actor and target UUIDs, including after account deletion. Owner membership and the Owner’s Auth account are protected. [Supabase database functions](https://supabase.com/docs/guides/database/functions), [Supabase Auth sessions](https://supabase.com/docs/guides/auth/sessions)

## Apply the role migration locally

In a checkout containing `20261215120000_add_account_roles.sql`, with the intended local Supabase stack running, check the migration history and preview pending migrations.

```sh
npx supabase@3.5.0 migration list --local
npx supabase@3.5.0 db push --local --dry-run
```

Check the database target and pending migrations, then apply them.

```sh
npx supabase@3.5.0 db push --local
```

## Activate your verified account as Owner

1. Confirm the role migration has been applied to the intended Supabase database. In **Authentication → Users**, locate your verified TurboRace account and copy its UUID and email address.
2. Connect as the trusted database operator. For the standard local TurboRace stack, use `docker exec -it supabase_db_turborace psql -U postgres -d postgres`. For a hosted project, use SQL Editor in that same project.
3. Replace both placeholders and run the following SQL.

   ```sql
   select private.bootstrap_owner(
     'PASTE_VERIFIED_USER_UUID_HERE'::uuid,
     'PASTE_VERIFIED_EMAIL_HERE'
   );
   ```

   The function checks that the UUID and email identify the same active, verified account and that the database has no Owner. It returns the promoted UUID and records the change in the audit log. A rejected call leaves memberships unchanged.

4. Reopen the account menu or reload TurboRace. Open **Admin Dashboard** and check for the **Owner** label, **Role Management**, and **Admin activity**.

## Verification

Run `npm run build` for TypeScript and the production bundle. Run `npx supabase@3.5.0 test db` against a disposable local Supabase project with the migrations applied and an empty Owner slot. The database tests roll back their fixtures. Browser tests should use a disposable project and verified test accounts for each role.

### Disposable local accounts

Use fictional identities such as Emma Larsson (`emma.larsson@example.test`), Oscar Berg (`oscar.berg@example.test`), and Sara Nilsson (`sara.nilsson@example.test`). For browser tests, create them in a dedicated local Supabase stack and set their names in **My Profile**. The pgTAP fixtures are created in transactions that roll back.

If an older disposable account is still needed, sign in as that player locally and set its display name. To remove an obsolete fixture, first verify that the dashboard is connected to your disposable local stack. Search for the account, expand the card, and match the full email and UUID to your fixture records. Use **Delete account** and type the confirmation only after approving removal of that specific account and its race results. Leave accounts of uncertain origin in place.

For confirmed legacy fixtures on the standard local TurboRace stack, use
`node scripts/clean-up-demo-users.mjs /path/to/local-manifest.json` to preview a rename.
The manifest is an array of objects with `id`, `oldEmail`, `newEmail`, and `displayName`.
Use the UUID and original email from the local fixture record and a fictional name
with a readable `example.test` address, such as Emma Larsson and `emma.larsson@example.test`.
Keep your manifest outside the repository. Add `--apply` after reviewing the preview.
The script updates login emails through the local Auth Admin API and saves the names
in player profiles. Rerun the same manifest to finish a partially completed update.
