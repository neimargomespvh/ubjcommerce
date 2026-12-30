#!/usr/bin/env bash
# Aplica migrations SQL do UbjCommerce no projeto Supabase.
# Preferências (nessa ordem):
#   1) supabase db push (CLI linkada)
#   2) psql com DATABASE_URL
#   3) lista os arquivos para colar no SQL Editor
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIG="$ROOT/supabase/migrations"

RED='\033[0;31m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'
log() { echo -e "${CYAN}>${NC} $*"; }
ok() { echo -e "${GREEN}✓${NC} $*"; }
err() { echo -e "${RED}✗${NC} $*" >&2; exit 1; }

mapfile -t FILES < <(ls -1 "$MIG"/*.sql 2>/dev/null | sort)
[[ ${#FILES[@]} -gt 0 ]] || err "Nenhuma migration em $MIG"

echo "Migrations (${#FILES[@]}):"
for f in "${FILES[@]}"; do echo "  - $(basename "$f")"; done
echo ""

if command -v supabase >/dev/null 2>&1 && [[ -f "$ROOT/supabase/config.toml" ]]; then
  if supabase status >/dev/null 2>&1 || [[ -n "${SUPABASE_PROJECT_REF:-}" ]]; then
    log "Tentando: supabase db push"
    (cd "$ROOT" && supabase db push) && { ok "Migrations aplicadas via Supabase CLI"; exit 0; }
    log "supabase db push falhou — tentando próximo método"
  fi
fi

if [[ -n "${DATABASE_URL:-}" ]] && command -v psql >/dev/null 2>&1; then
  log "Aplicando via psql (DATABASE_URL)"
  for f in "${FILES[@]}"; do
    log "→ $(basename "$f")"
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
  done
  ok "Todas as migrations aplicadas via psql"
  exit 0
fi

cat <<MSG
Não foi possível aplicar automaticamente.

Opções:
  A) Supabase CLI
       supabase login
       supabase link --project-ref SEU_REF
       ./scripts/apply_migrations.sh

  B) psql
       export DATABASE_URL='postgresql://postgres:SENHA@db.xxx.supabase.co:5432/postgres'
       ./scripts/apply_migrations.sh

  C) Manual — SQL Editor do Supabase, nesta ordem:
MSG
for f in "${FILES[@]}"; do echo "       $(basename "$f")"; done
exit 1
