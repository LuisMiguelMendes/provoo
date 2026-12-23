#!/usr/bin/env bash
# Aplica migrations + testes RLS num Postgres LOCAL descartável (nunca toca no Supabase real).
# Uso: PGHOST=localhost PGUSER=postgres ./scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="rls_test_$$"
cleanup() { dropdb --if-exists "$DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT
createdb "$DB"
export PGDATABASE="$DB"
psql -v ON_ERROR_STOP=1 -q -f scripts/test-db-stub.sql
for f in supabase/migrations/*.sql; do
  echo "→ aplicando $f"
  psql -v ON_ERROR_STOP=1 -q -f "$f" 2>&1 | grep -v '^$' || true
  [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "FALHOU: $f"; exit 1; }
done
out=$(psql -v ON_ERROR_STOP=1 -f supabase/tests/01_rls_test.sql 2>&1) || { printf '%s\n' "$out"; exit 1; }
printf '%s\n' "$out"
if printf '%s\n' "$out" | grep -q '^FALHA'; then exit 1; fi
