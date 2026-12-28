# Admin Dashboard

Admins and the Owner can open **Admin Dashboard** from the account menu, or go to `/admin`.

## Permissions

| Action | Player | Admin | Owner |
| --- | --- | --- | --- |
| Race and access own profile and settings | Yes | Yes | Yes |
| Search and filter registered accounts | | Yes | Yes |
| Restrict, unrestrict, clear results or delete Player accounts | | Yes | Yes |
| Moderate or delete Admin accounts | | | Yes |
| Promote verified, unrestricted Players or demote Admins | | | Yes |
| Review role changes and moderation history | | | Yes |

The database checks the role and login session on every Admin request, so hiding a button is not the only protection.

- A demoted Admin loses access at once but stays logged in as a Player.
- Restricting a player logs them out. They can log in again when the restriction is removed.
- Deleting an account also deletes its profile, settings and race results. It cannot be undone.
- Role changes, clearing results and deletion must be confirmed first.
- The activity log keeps the account IDs even after an account is deleted.
- The Owner account cannot be deleted or demoted from the dashboard.

## Make your account the Owner

1. Check that all migrations are applied. In **Authentication → Users**, locate your verified TurboRace account and copy its UUID and email address.
2. Connect to the database. For the local database, use `docker exec -it supabase_db_turborace psql -U postgres -d postgres`. For a hosted project, use the SQL Editor in Supabase.
3. Replace both placeholders and run the following SQL.

   ```sql
   select private.bootstrap_owner(
     'PASTE_VERIFIED_USER_UUID_HERE'::uuid,
     'PASTE_VERIFIED_EMAIL_HERE'
   );
   ```

   The function checks that the UUID and email belong to the same verified account and that there is no Owner yet.

4. Reload TurboRace, open **Admin Dashboard** and check that it shows the **Owner** label.

## Test accounts

`npm run test:db` checks the roles and permissions in a temporary database.

To try the dashboard by hand, use a local database and fictional accounts such as `emma.larsson@example.test`. Before deleting an account, check its email and UUID. Deleting it also removes its race results.
