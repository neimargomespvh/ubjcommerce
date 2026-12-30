#!/usr/bin/env bash
# =============================================================================
# criar_repo_github.sh
# Cria o repositório no GitHub (se não existir) e publica/atualiza o código.
#
# Uso:
#   ./criar_repo_github.sh
#   ./criar_repo_github.sh --name comercio-erp --private
#   ./criar_repo_github.sh --name comercio --public -m "feat: release v1.6"
#   ./criar_repo_github.sh --update-only -m "chore: sync"
#   GIT_TOKEN=ghp_xxx ./criar_repo_github.sh --name comercio
#
# Requisitos (uma das opções):
#   A) GitHub CLI autenticado:  gh auth login
#   B) Token:                   export GIT_TOKEN=ghp_...
# =============================================================================
set -euo pipefail

DEFAULT_OWNER="neimargomespvh"
DEFAULT_REPO_NAME="comercio"
DEFAULT_BRANCH="main"
DEFAULT_USER_NAME="Neimar Gomes"
DEFAULT_USER_EMAIL="neimargomespvh@gmail.com"
DEFAULT_DESCRIPTION="ERP Comercial Multiloja & PDV Offline — React, Supabase, PWA, auditoria"

OWNER="${GITHUB_OWNER:-$DEFAULT_OWNER}"
REPO_NAME="${GITHUB_REPO:-$DEFAULT_REPO_NAME}"
BRANCH="${BRANCH:-$DEFAULT_BRANCH}"
VISIBILITY="private"   # private | public
DESCRIPTION="$DEFAULT_DESCRIPTION"
COMMIT_MSG=""
UPDATE_ONLY=0
DRY_RUN=0
SKIP_PUSH=0
FORCE_PUSH=0
SOURCE_DIR=""

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

log()  { echo -e "${CYAN}>${NC} $*"; }
ok()   { echo -e "${GREEN}✓${NC} $*"; }
warn() { echo -e "${YELLOW}!${NC} $*"; }
err()  { echo -e "${RED}✗${NC} $*" >&2; }

usage() {
  cat <<USAGE
${BOLD}Criar repositório e sincronizar no GitHub — ERP Comercial${NC}

Uso: $0 [opções]

Criação / destino:
  --name NAME         Nome do repositório (padrão: ${DEFAULT_REPO_NAME})
  --owner USER        Dono GitHub (padrão: ${DEFAULT_OWNER})
  --public            Repositório público
  --private           Repositório privado (padrão)
  --description TXT   Descrição no GitHub
  -b, --branch NAME   Branch (padrão: main)

Modo:
  --update-only       Não tenta criar o repo; só commit + push
  --dir PATH          Pasta do projeto (padrão: diretório atual)
  -m, --message MSG   Mensagem do commit
  --skip-push         Só commit local
  --force-push        git push --force-with-lease (cuidado)
  --dry-run           Simula, não cria repo nem faz push
  -h, --help          Ajuda

Autenticação:
  export GIT_TOKEN=ghp_seu_token     # API + push HTTPS
  # ou
  gh auth login                      # GitHub CLI

Exemplos:
  $0 --name comercio --private --init-friendly
  $0 --name comercio-erp --public -m "feat: v1.6.1"
  $0 --update-only -m "chore: atualização"
  GIT_TOKEN=ghp_xxx $0 --name comercio --owner neimargomespvh
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --name) REPO_NAME="${2:-}"; shift 2 ;;
    --owner) OWNER="${2:-}"; shift 2 ;;
    --public) VISIBILITY="public"; shift ;;
    --private) VISIBILITY="private"; shift ;;
    --description) DESCRIPTION="${2:-}"; shift 2 ;;
    -b|--branch) BRANCH="${2:-}"; shift 2 ;;
    --update-only) UPDATE_ONLY=1; shift ;;
    --dir) SOURCE_DIR="${2:-}"; shift 2 ;;
    -m|--message) COMMIT_MSG="${2:-}"; shift 2 ;;
    --skip-push) SKIP_PUSH=1; shift ;;
    --force-push) FORCE_PUSH=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --init-friendly) shift ;; # alias visual, comportamento padrão já cria
    -h|--help) usage; exit 0 ;;
    *) err "Opção desconhecida: $1"; usage; exit 1 ;;
  esac
done

if ! command -v git >/dev/null 2>&1; then
  err "Git não instalado. sudo apt install git"
  exit 1
fi

# Diretório de trabalho
if [[ -n "$SOURCE_DIR" ]]; then
  cd "$SOURCE_DIR"
elif [[ -f "$(dirname "$0")/package.json" ]]; then
  cd "$(dirname "$0")"
elif [[ -f "$(dirname "$0")/../package.json" ]]; then
  cd "$(dirname "$0")/.."
fi
ROOT="$(pwd)"
log "Projeto: $ROOT"

REPO_SLUG="${OWNER}/${REPO_NAME}"
REPO_HTTPS="https://github.com/${REPO_SLUG}.git"
REPO_SSH="git@github.com:${REPO_SLUG}.git"

has_gh() { command -v gh >/dev/null 2>&1; }
has_token() { [[ -n "${GIT_TOKEN:-}" ]]; }
has_curl() { command -v curl >/dev/null 2>&1; }

# ---------------------------------------------------------------------------
# Criar repositório no GitHub
# ---------------------------------------------------------------------------
repo_exists() {
  if has_gh && gh auth status >/dev/null 2>&1; then
    gh repo view "$REPO_SLUG" >/dev/null 2>&1 && return 0
    return 1
  fi
  if has_token && has_curl; then
    local code
    code=$(curl -s -o /dev/null -w "%{http_code}" \
      -H "Authorization: Bearer ${GIT_TOKEN}" \
      -H "Accept: application/vnd.github+json" \
      "https://api.github.com/repos/${REPO_SLUG}")
    [[ "$code" == "200" ]] && return 0
    return 1
  fi
  # Sem como verificar — assume que pode não existir
  return 1
}

create_repo() {
  log "Criando repositório GitHub: ${REPO_SLUG} (${VISIBILITY})"

  if [[ $DRY_RUN -eq 1 ]]; then
    log "[dry-run] criaria ${REPO_SLUG}"
    return 0
  fi

  # Preferir GitHub CLI
  if has_gh && gh auth status >/dev/null 2>&1; then
    local vis_flag="--private"
    [[ "$VISIBILITY" == "public" ]] && vis_flag="--public"
    if gh repo view "$REPO_SLUG" >/dev/null 2>&1; then
      warn "Repositório já existe: ${REPO_SLUG}"
      return 0
    fi
    gh repo create "$REPO_SLUG" $vis_flag \
      --description "$DESCRIPTION" \
      --disable-wiki \
      --confirm 2>/dev/null \
      || gh repo create "$REPO_SLUG" $vis_flag -d "$DESCRIPTION"
    ok "Repositório criado via gh CLI"
    return 0
  fi

  # API REST com token
  if has_token && has_curl; then
    local payload private_bool
    private_bool=true
    [[ "$VISIBILITY" == "public" ]] && private_bool=false
    payload=$(cat <<JSON
{
  "name": "${REPO_NAME}",
  "description": $(printf '%s' "$DESCRIPTION" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))' 2>/dev/null || echo "\"$DESCRIPTION\""),
  "private": ${private_bool},
  "auto_init": false,
  "has_wiki": false
}
JSON
)
    local response code
    response=$(curl -s -w "\n%{http_code}" \
      -X POST \
      -H "Authorization: Bearer ${GIT_TOKEN}" \
      -H "Accept: application/vnd.github+json" \
      -H "Content-Type: application/json" \
      "https://api.github.com/user/repos" \
      -d "$payload")
    code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')
    if [[ "$code" == "201" ]]; then
      ok "Repositório criado via API GitHub"
      return 0
    fi
    if echo "$body" | grep -qi "already exists"; then
      warn "Repositório já existe (API)"
      return 0
    fi
    # Tentar org-style se owner != user autenticado — user/repos cria no usuário do token
    err "Falha ao criar repositório (HTTP $code)"
    echo "$body" | head -c 500
    echo ""
    exit 1
  fi

  err "Não foi possível criar o repositório automaticamente."
  echo "  Instale e autentique:  gh auth login"
  echo "  Ou defina:             export GIT_TOKEN=ghp_seu_token"
  echo "  Depois crie manualmente em: https://github.com/new"
  echo "  Nome sugerido: ${REPO_SLUG}"
  exit 1
}

# ---------------------------------------------------------------------------
# Git local
# ---------------------------------------------------------------------------
ensure_git_local() {
  if [[ ! -d .git ]]; then
    log "git init (branch ${BRANCH})"
    if [[ $DRY_RUN -eq 0 ]]; then
      git init
      git branch -M "$BRANCH"
    fi
    ok "Repositório local inicializado"
  else
    log "Repositório git local já existe"
    local cur
    cur="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")"
    if [[ "$cur" != "$BRANCH" && "$cur" != "HEAD" && -n "$cur" ]]; then
      warn "Branch atual: $cur (configurado: $BRANCH)"
    fi
  fi

  local name email
  name="$(git config user.name 2>/dev/null || true)"
  email="$(git config user.email 2>/dev/null || true)"
  if [[ -z "$name" ]]; then
    git config user.name "$DEFAULT_USER_NAME"
    ok "user.name = $DEFAULT_USER_NAME"
  fi
  if [[ -z "$email" ]]; then
    git config user.email "$DEFAULT_USER_EMAIL"
    ok "user.email = $DEFAULT_USER_EMAIL"
  fi
}

ensure_remote() {
  if git remote get-url origin >/dev/null 2>&1; then
    local current
    current="$(git remote get-url origin)"
    if [[ "$current" != "$REPO_HTTPS" && "$current" != "$REPO_SSH" ]]; then
      warn "Atualizando origin: $current → $REPO_HTTPS"
      [[ $DRY_RUN -eq 0 ]] && git remote set-url origin "$REPO_HTTPS"
    else
      log "origin: $current"
    fi
  else
    log "Adicionando origin → $REPO_HTTPS"
    [[ $DRY_RUN -eq 0 ]] && git remote add origin "$REPO_HTTPS"
    ok "origin configurado"
  fi
}

commit_all() {
  log "Staging arquivos..."
  if [[ $DRY_RUN -eq 1 ]]; then
    git status -sb || true
    return 0
  fi
  git add -A

  if git diff --cached --quiet 2>/dev/null; then
    # Pode haver commits locais ainda não enviados
    if git status -sb | grep -q 'ahead'; then
      warn "Sem arquivos novos; há commits locais para push"
      return 0
    fi
    ok "Working tree limpa (nada novo para commit)"
    return 0
  fi

  if [[ -z "$COMMIT_MSG" ]]; then
    local ver
    ver="$(grep -oE '"version"[[:space:]]*:[[:space:]]*"[^"]+"' package.json 2>/dev/null | head -1 | cut -d'"' -f4 || true)"
    if [[ -n "$ver" ]]; then
      COMMIT_MSG="chore: publish ERP Comercial v${ver}"
    else
      COMMIT_MSG="chore: sync $(date -u +%Y-%m-%d)"
    fi
  fi

  git commit -m "$COMMIT_MSG"
  ok "Commit: $COMMIT_MSG"
}

do_push() {
  if [[ $SKIP_PUSH -eq 1 ]]; then
    warn "Push ignorado (--skip-push)"
    return 0
  fi
  if [[ $DRY_RUN -eq 1 ]]; then
    log "[dry-run] git push -u origin $BRANCH"
    return 0
  fi

  local url="$REPO_HTTPS"
  if has_token; then
    url="https://${GIT_TOKEN}@github.com/${REPO_SLUG}.git"
  fi

  log "Push → ${REPO_SLUG} (${BRANCH})"
  # Tentar pull --rebase se remoto já tiver commits
  if git ls-remote --exit-code "$url" "refs/heads/${BRANCH}" >/dev/null 2>&1; then
    git fetch "$url" "$BRANCH" 2>/dev/null || true
    if git rev-parse --verify "FETCH_HEAD" >/dev/null 2>&1; then
      git pull --rebase "$url" "$BRANCH" 2>/dev/null || warn "Rebase não aplicado (primeiro push ou divergência)"
    fi
  fi

  local force_flag=()
  [[ $FORCE_PUSH -eq 1 ]] && force_flag=(--force-with-lease)

  if has_token; then
    git push "${force_flag[@]}" -u "$url" "HEAD:refs/heads/${BRANCH}"
  else
    git push "${force_flag[@]}" -u origin "$BRANCH"
  fi
  ok "Código publicado em https://github.com/${REPO_SLUG}"
}

# ---------------------------------------------------------------------------
# Execução
# ---------------------------------------------------------------------------
echo ""
echo -e "${BOLD}══════════════════════════════════════════════${NC}"
echo -e "${BOLD}  GitHub: criar repo + publicar ERP Comercial ${NC}"
echo -e "${BOLD}══════════════════════════════════════════════${NC}"
echo -e "  Repo:    ${BOLD}${REPO_SLUG}${NC}"
echo -e "  Visib.:  ${VISIBILITY}"
echo -e "  Branch:  ${BRANCH}"
echo -e "  Pasta:   ${ROOT}"
echo ""

if [[ $UPDATE_ONLY -eq 0 ]]; then
  if repo_exists; then
    warn "Repositório ${REPO_SLUG} já existe — seguindo para atualização"
  else
    create_repo
  fi
else
  log "Modo --update-only (não cria repositório)"
fi

ensure_git_local
ensure_remote
commit_all
do_push

echo ""
ok "Concluído"
echo -e "  URL:  ${BOLD}https://github.com/${REPO_SLUG}${NC}"
echo -e "  Git:  ${BOLD}${REPO_HTTPS}${NC}"
echo ""
git status -sb 2>/dev/null || true
