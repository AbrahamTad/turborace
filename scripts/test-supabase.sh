#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
# Use the same immutable Supabase image across registries. Try GHCR first
# on cold runners because public ECR can rate-limit shared runner IPs.
select_image() {
  local name=$1 digest=$2 registry image
  local registries=(ghcr.io public.ecr.aws docker.io)

  for registry in "${registries[@]}"; do
    image="$registry/supabase/$name@$digest"
    if docker image inspect "$image" >/dev/null 2>&1; then
      printf '%s\n' "$image"
      return
    fi
  done

  for registry in "${registries[@]}"; do
    image="$registry/supabase/$name@$digest"
    if docker pull "$image" >&2; then
      printf '%s\n' "$image"
      return
    fi
  done

  printf 'Could not pull the pinned Supabase %s image from any configured registry.\n' "$name" >&2
  return 1
}

# postgres:17.12.0.006, gotrue:v2.199.0 and pg_prove:3.36
postgres_image=$(select_image postgres sha256:1fe65f6411963e7aee04b9bbf4dbec784879cf179e447ca54b040454bb01e6a7)
auth_image=$(select_image gotrue sha256:85c8323c05854ba911a8b2968c513e7e1b4cf7ebf75a30124ae923e7127cf01f)
prove_image=$(select_image pg_prove sha256:eda7c5e68719e9c8287e78c017118407b48df904a51c935f5ab6098b8c0bc6bc)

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
