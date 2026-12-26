#!/usr/bin/env bash
# Ejecuta las pruebas de base de datos en una base desechable.
#
# Modo 1 (por defecto): PostgreSQL local "puro" (15+). Usa el stub de Supabase.
#   TEST_PG_URL=postgresql://postgres@localhost:5432/postgres ./scripts/test-db.sh
#
# Modo 2: base local de Supabase CLI (`supabase start`, puerto 54322). No usa el stub.
#   ./scripts/test-db.sh --supabase
#   (Reinicia la base con `supabase db reset` antes, porque las pruebas insertan datos.)
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" == "--supabase" ]]; then
  URL="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
  for t in supabase/tests/0[1-9]_*.sql supabase/tests/[1-9][0-9]_*.sql; do
    psql "$URL" -v ON_ERROR_STOP=1 -q -f "$t"
  done
  exit 0
fi

ADMIN_URL="${TEST_PG_URL:-postgresql://postgres@localhost:5432/postgres}"
DB="checador_test_$$"
BASE="${ADMIN_URL%/*}"

psql "$ADMIN_URL" -q -c "create database $DB"
trap 'psql "$ADMIN_URL" -q -c "drop database if exists $DB with (force)"' EXIT

psql "$BASE/$DB" -v ON_ERROR_STOP=1 -q -f supabase/tests/00_local_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  psql "$BASE/$DB" -v ON_ERROR_STOP=1 -q -f "$f"
done
set +e
OUT=""
STATUS=0
for t in supabase/tests/0[1-9]_*.sql supabase/tests/[1-9][0-9]_*.sql; do
  OUT+=$(psql "$BASE/$DB" -v ON_ERROR_STOP=1 -q -f "$t" 2>&1)$'\n'
  STATUS=$?
  [[ $STATUS -ne 0 ]] && break
done
set -e
echo "$OUT" | grep -E 'OK|SKIP|ERROR|PASARON|FATAL|CONTEXT' || true
if [[ $STATUS -ne 0 ]]; then
  echo "=== FALLÓ $(basename "$t"): revisa el ERROR de arriba ==="
else
  echo "=== TODAS LAS PRUEBAS DE BASE DE DATOS PASARON ==="
fi
exit $STATUS
