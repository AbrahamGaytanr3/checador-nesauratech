#!/usr/bin/env bash
# Etapa 7: prueba de carga ligera del registro a NIVEL BASE DE DATOS.
# 50 colaboradores distintos, 50 conexiones simultáneas, cada una ejecuta ciclos
# entrada → inicio descanso → fin descanso → salida con fn_register_attendance (RLS activo).
# NO mide la capa HTTP/Next.js ni la latencia de red a Supabase (ver docs/REPORTE_SEGURIDAD.md).
# Uso (PostgreSQL local, como postgres):  TEST_PG_URL=postgresql:///postgres bash scripts/load-test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ADMIN_URL="${TEST_PG_URL:-postgresql://postgres@localhost:5432/postgres}"
DB="checador_load_$$"
BASE="${ADMIN_URL%/*}"
CLIENTS="${CLIENTS:-50}"
SECONDS_RUN="${SECONDS_RUN:-20}"
psql "$ADMIN_URL" -q -c "create database $DB"
trap 'psql "$ADMIN_URL" -q -c "drop database if exists $DB with (force)"' EXIT
U="$BASE/$DB"
psql "$U" -v ON_ERROR_STOP=1 -q -f supabase/tests/00_local_supabase_stub.sql
for f in supabase/migrations/*.sql; do psql "$U" -v ON_ERROR_STOP=1 -q -f "$f" 2>/dev/null; done

psql "$U" -v ON_ERROR_STOP=1 -q <<SQL
insert into auth.users (id, email)
  select ('99000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'u' || g || '@carga.mx' from generate_series(0, $CLIENTS) g;
set request.jwt.claim.sub = '99000000-0000-0000-0000-000000000000';
set role authenticated;
select set_config('app.co', public.fn_create_company('Carga SA', 'Matriz', 'America/Mexico_City')::text, false);
reset role;
insert into public.geofences (company_id, branch_id, center_lat, center_lng, radius_m)
  select company_id, id, 21.019, -101.2574, 100 from public.branches;
update public.profiles set company_id = (select id from public.companies limit 1) where id <> '99000000-0000-0000-0000-000000000000';
insert into public.user_roles (company_id, user_id, role)
  select (select id from public.companies limit 1), p.id, 'collaborator' from public.profiles p where p.id <> '99000000-0000-0000-0000-000000000000';
insert into public.employees (company_id, branch_id, user_id, employee_code, full_name)
  select (select id from public.companies limit 1), (select id from public.branches limit 1), p.id, 'C-' || lpad(row_number() over ()::text, 3, '0'), 'Carga ' || row_number() over ()
    from public.profiles p where p.id <> '99000000-0000-0000-0000-000000000000';
SQL
LOAD="$(mktemp -d)"
trap 'rm -rf "$LOAD"; psql "$ADMIN_URL" -q -c "drop database if exists $DB with (force)"' EXIT
mk() { # $1 tipo de evento; la mitad de las veces se reintenta con la MISMA llave (doble clic / reintento de red)
cat <<SQL
\set n :client_id + 1
\set r random(1, 2000000000)
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '99000000-0000-0000-0000-' || lpad(:n::text, 12, '0'), true);
SELECT public.fn_register_attendance('$1', md5('$1-' || :n || '-' || :r)::uuid, 21.019, -101.2574, 10)->>'code';
COMMIT;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '99000000-0000-0000-0000-' || lpad(:n::text, 12, '0'), true);
SELECT public.fn_register_attendance('$1', md5('$1-' || :n || '-' || :r)::uuid, 21.019, -101.2574, 10)->>'code';
COMMIT;
SQL
}
{ mk check_in; mk break_start; mk break_end; mk check_out; } | sed '2,$ {/^\\set n/d}' > "$LOAD/flow.sql"
echo "== pgbench: $CLIENTS conexiones, ${SECONDS_RUN}s =="
pgbench "$U" -n -c "$CLIENTS" -j 4 -T "$SECONDS_RUN" -r -l --log-prefix="$LOAD/lat" -f "$LOAD/flow.sql" 2>&1 | tail -22
echo "== Latencia por CICLO completo (4 movimientos + 4 reintentos con la misma llave = 8 llamadas), ms =="
cat "$LOAD"/lat.* | awk '{print $3/1000}' | sort -n | awk '{a[NR]=$1} END{printf "n=%d  p50=%.1f ms  p95=%.1f ms  p99=%.1f ms  max=%.1f ms\n", NR, a[int(NR*0.50)], a[int(NR*0.95)], a[int(NR*0.99)], a[NR]}'
echo "== Resultado en la base =="
psql "$U" -At -c "select 'intentos totales: ' || count(*) from public.attendance_attempts union all
                  select 'eventos aceptados: ' || count(*) from public.attendance_events where status = 'accepted'"
psql "$U" -At -c "select 'rechazos por código: ' || coalesce(string_agg(code || '=' || n, ', '), 'ninguno') from (select reason_code as code, count(*) n from public.attendance_attempts group by 1) x" 
psql "$U" -At -c "select 'duplicados por (colaborador, llave de idempotencia): ' || count(*) from (select 1 from public.attendance_events where idempotency_key is not null group by employee_id, idempotency_key having count(*) > 1) d"
psql "$U" -At -c "select 'secuencias inválidas (dos entradas sin salida / salida sin entrada): ' || count(*) from (
  select employee_id, event_type, lag(event_type) over (partition by employee_id order by server_timestamp, seq) prev
    from public.attendance_events where status = 'accepted') s
  where (event_type = 'check_in' and prev in ('check_in','break_start','break_end'))
     or (event_type = 'check_out' and (prev is null or prev = 'check_out'))
     or (event_type = 'break_start' and (prev is null or prev in ('check_out','break_start')))
     or (event_type = 'break_end' and (prev is distinct from 'break_start'))"
psql "$U" -At -c "select 'colaboradores con registros: ' || count(distinct employee_id) from public.attendance_events"
