#!/usr/bin/env bash
# ROADMAP DB-02 : Supabase local (Docker) pour tester l'application sans toucher la production.
#
#   npm run local:start   démarre la pile ; à la première fois, crée la base avec les migrations de supabase/migrations/
#                         (baseline puis suivantes) et les données fictives (dev-local/supabase/seeds/10_demo_data.sql)
#   npm run dev:local     lance l'application sur cette base (http://localhost:5173)
#   npm run local:reset   recrée la base locale à partir de zéro (migrations + données fictives)
#   npm run local:stop    arrête la pile (les données locales sont gardées)
#   npm run local:status  adresses et état de la pile
#
# Tout se passe dans dev-local/ : la configuration de production (supabase/) n'est jamais utilisée.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORKDIR="$ROOT/dev-local"
MIGRATIONS="$WORKDIR/supabase/migrations"
ENV_FILE="$ROOT/.env.localdb"

# OrbStack : socket Docker et commande `docker` utilisables même si le terminal ne les connaît pas encore.
if [ -z "${DOCKER_HOST:-}" ] && [ ! -S /var/run/docker.sock ] && [ -S "$HOME/.orbstack/run/docker.sock" ]; then
  export DOCKER_HOST="unix://$HOME/.orbstack/run/docker.sock"
fi
if ! command -v docker >/dev/null 2>&1 && [ -x /Applications/OrbStack.app/Contents/MacOS/xbin/docker ]; then
  export PATH="/Applications/OrbStack.app/Contents/MacOS/xbin:$PATH"
fi

supabase_local() {
  supabase --workdir "$WORKDIR" "$@"
}

# La base locale rejoue les migrations de production (baseline DB-01 puis les suivantes) :
# une nouvelle migration s'essaie ici avec `local:reset` avant `supabase:push`.
copy_migrations() {
  rm -rf "$MIGRATIONS"
  mkdir -p "$MIGRATIONS"
  cp "$ROOT"/supabase/migrations/*.sql "$MIGRATIONS/"
  rm -f "$WORKDIR/supabase/seeds/00_schema.sql" # ancienne copie du schéma (0.3.119-0.3.120)
}

write_env() {
  local status api_url anon_key
  status="$(supabase_local status -o env)"
  api_url="$(printf '%s\n' "$status" | sed -n 's/^API_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')"
  anon_key="$(printf '%s\n' "$status" | sed -n 's/^ANON_KEY="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')"
  if [ -z "$api_url" ] || [ -z "$anon_key" ]; then
    echo "Impossible de lire l'adresse ou la clé du Supabase local (supabase status)." >&2
    exit 1
  fi
  cat >"$ENV_FILE" <<EOF
# Généré par scripts/local-supabase.sh : application branchée sur le Supabase LOCAL (npm run dev:local).
VITE_SUPABASE_URL=$api_url
VITE_SUPABASE_ANON_KEY=$anon_key
VITE_DISABLE_PUSH_IN_DEV=true
EOF
}

print_help() {
  cat <<EOF

Supabase local prêt.
  Application : npm run dev:local   puis http://localhost:5173
  Comptes     : admin@local.test, validateur@local.test, proprio@local.test, proprio2@local.test,
                famille@local.test, attente@local.test   (mot de passe : motdepasse)
  Studio      : http://127.0.0.1:54423   (tables et données)
  Emails      : http://127.0.0.1:54424   (emails de connexion ; aucun n'est envoyé)
EOF
}

case "${1:-}" in
  start)
    copy_migrations
    supabase_local start
    write_env
    print_help
    ;;
  reset)
    copy_migrations
    supabase_local db reset
    write_env
    print_help
    ;;
  stop)
    supabase_local stop
    ;;
  status)
    supabase_local status
    print_help
    ;;
  *)
    echo "Usage : $0 start|reset|stop|status" >&2
    exit 1
    ;;
esac
