#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
postgres_image=public.ecr.aws/supabase/postgres:17.12.0.006
auth_image=public.ecr.aws/supabase/gotrue:v2.199.0
prove_image=public.ecr.aws/supabase/pg_prove:3.36
fixture_password=turborace-sql-test-fixture
# The container has its own temporary data directory and no published ports.
database=$(docker run --rm -d --network none --tmpfs /var/lib/postgresql/data \
  -e "POSTGRES_PASSWORD=$fixture_password" "$postgres_image")
trap 'docker stop "$database" >/dev/null' EXIT

# TCP is ready only after the image has finished its initial migrations.
for ((attempt=0; attempt<60; attempt++)); do
  if docker exec "$database" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then
    break
  fi
  if ((attempt == 59)); then
    docker logs "$database" >&2
    exit 1
  fi
  sleep 1
done

# Initialize auth.users and auth.sessions using the actual Supabase Auth migrations.
if ! auth_log=$(docker run --rm --network "container:$database" \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_NAMESPACE=auth \
  -e "GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:$fixture_password@127.0.0.1:5432/postgres" \
  -e GOTRUE_SITE_URL=http://localhost -e API_EXTERNAL_URL=http://localhost \
  -e GOTRUE_JWT_SECRET=issue15-fixture-only-unused-signing-key \
  "$auth_image" auth migrate 2>&1); then
  printf '%s\n' "$auth_log" >&2
  exit 1
fi

for migration in supabase/migrations/*.sql; do
  docker exec -i "$database" psql -U postgres -Xq -v ON_ERROR_STOP=1 < "$migration"
done

docker run --rm --network "container:$database" \
  --mount "type=bind,source=$PWD/supabase/tests,target=/tests,readonly" \
  -e "PGPASSWORD=$fixture_password" "$prove_image" \
  sh -c 'exec pg_prove --host 127.0.0.1 --username postgres --dbname postgres /tests/*.test.sql'
