#!/usr/bin/env bash
# ROADMAP OPS-01 : tests des règles d'accès (RLS) sur une base Postgres 17 jetable.
#
# Crée un cluster temporaire, charge une simulation de Supabase (supabase/tests/rls/00_*),
# puis supabase/schema.sql (instantané de la production), les migrations plus récentes que
# l'instantané (ligne « Dernière migration incluse » de son en-tête), le jeu de données et les tests
# (supabase/tests/rls/*.sql, dans l'ordre). Aucune connexion à la production.
#
# Binaires Postgres : variable PG_BIN, sinon /opt/homebrew/opt/postgresql@17/bin, sinon le PATH.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TEST_DIR="$ROOT/supabase/tests/rls"
PG_BIN="${PG_BIN:-}"
if [ -z "$PG_BIN" ]; then
  if [ -x /opt/homebrew/opt/postgresql@17/bin/postgres ]; then
    PG_BIN=/opt/homebrew/opt/postgresql@17/bin
  else
    PG_BIN="$(dirname "$(command -v postgres || command -v pg_ctl)")"
  fi
fi

PG_VERSION="$("$PG_BIN/postgres" --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')"
if [ "$PG_VERSION" -lt 17 ]; then
  echo "Postgres 17 ou plus est requis (trouvé : $PG_VERSION dans $PG_BIN)." >&2
  exit 1
fi

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/lpm-rls.XXXXXX")"
PORT="${RLS_TEST_PORT:-55433}"

cleanup() {
  "$PG_BIN/pg_ctl" -D "$WORK_DIR/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

"$PG_BIN/initdb" -D "$WORK_DIR/data" -U postgres --auth=trust --encoding=UTF8 --locale=C >/dev/null
"$PG_BIN/pg_ctl" -D "$WORK_DIR/data" -o "-p $PORT -k $WORK_DIR -c listen_addresses='' -c timezone=Europe/Paris" -l "$WORK_DIR/postgres.log" -w start >/dev/null

run_sql() {
  "$PG_BIN/psql" -h "$WORK_DIR" -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 "$@"
}

run_sql -f "$TEST_DIR/00_supabase_stubs.sql"

# Instantané de prod sans ce que seule la plateforme Supabase fournit
# (extensions maison, propriétaire de la publication realtime).
grep -v -E '^CREATE EXTENSION IF NOT EXISTS "(pg_stat_statements|supabase_vault)"|^ALTER PUBLICATION "supabase_realtime"' "$ROOT/supabase/schema.sql" >"$WORK_DIR/schema.sql"
run_sql -f "$WORK_DIR/schema.sql" >/dev/null

# Migrations pas encore dans l'instantané : testées ici avant d'être appliquées à la production.
snapshot_version="$(sed -n -E 's/^-- Dernière migration incluse : ([0-9]{14})$/\1/p' "$ROOT/supabase/schema.sql")"
if [ -z "$snapshot_version" ]; then
  echo "En-tête de supabase/schema.sql : ligne « Dernière migration incluse » introuvable." >&2
  exit 1
fi
for migration in "$ROOT"/supabase/migrations/*.sql; do
  version="$(basename "$migration" | cut -d_ -f1)"
  if [ "$version" -gt "$snapshot_version" ]; then
    echo "+ migration en attente : $(basename "$migration")"
    run_sql -f "$migration" >/dev/null
  fi
done

failed=0
passed=0
for file in "$TEST_DIR"/[1-9]*.sql; do
  name="$(basename "$file")"
  if output="$(run_sql -f "$file" 2>&1)"; then
    count="$(printf '%s\n' "$output" | grep -c 'NOTICE:  ok - ' || true)"
    passed=$((passed + count))
    echo "✓ $name ($count)"
  else
    failed=1
    echo "✗ $name"
    printf '%s\n' "$output" | grep -E 'ERROR|ÉCHEC' | sed 's/^/    /'
  fi
done

if [ "$failed" -ne 0 ]; then
  echo "Tests RLS : échec."
  exit 1
fi
echo "Tests RLS : $passed vérifications réussies."
