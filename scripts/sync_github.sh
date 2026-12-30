#!/usr/bin/env bash
# =============================================================================
# sync_github.sh — Sincroniza o ERP Comercial com o GitHub
# Uso:
#   ./scripts/sync_github.sh
#   ./scripts/sync_github.sh -m "feat: dashboard de auditoria"
#   ./scripts/sync_github.sh --init
#   ./scripts/sync_github.sh --status
#   ./scripts/sync_github.sh --pull-only
#   REPO_URL=https://github.com/USER/REPO.git ./scripts/sync_github.sh
# =============================================================================
set -euo pipefail

# --- Configuração padrão (pode sobrescrever por env ou flags) ---
DEFAULT_REPO_URL="https://github.com/neimargomespvh/comercio.git"
DEFAULT_BRANCH="main"
DEFAULT_USER_NAME="Neimar Gomes"
DEFAULT_USER_EMAIL="neimargomespvh@gmail.com"

REPO_URL="${REPO_URL:-$DEFAULT_REPO_URL}"
BRANCH="${BRANCH:-$DEFAULT_BRANCH}"
COMMIT_MSG=""
DO_INIT=0
STATUS_ONLY=0
PULL_ONLY=0
DRY_RUN=0
SKIP_PUSH=0
ALLOW_EMPTY=0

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
${BOLD}Sincronização GitHub — ERP Comercial Multiloja${NC}

Uso: $0 [opções]

Opções:
  -m, --message MSG   Mensagem do commit (senão pergunta ou gera automática)
  --init              git init + remote origin (se ainda não for repositório)
  --status            Só mostra status e remote; não altera nada
  --pull-only         Só puxa do remoto (fetch + pull --rebase)
  --skip-push         Commit local sem push
  --allow-empty       Permite commit vazio
  --dry-run           Mostra o que faria, sem executar push/commit
  -b, --branch NAME   Branch (padrão: main)
  -r, --repo URL      URL do repositório remoto
  -h, --help          Esta ajuda

Variáveis de ambiente:
  REPO_URL    URL do GitHub
  BRANCH      Nome da branch
  GIT_TOKEN   (opcional) Personal Access Token — evita prompt de senha no HTTPS

Autenticação HTTPS com token:
  git push usando URL: https://<TOKEN>@github.com/USER/REPO.git
  ou: gh auth login   /   ssh -T git@github.com

Exemplos:
  $0 -m "chore: sync v1.6.0"
  $0 --init -m "feat: primeira publicação"
  REPO_URL=https://github.com/meu-user/meu-repo.git $0
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -m|--message) COMMIT_MSG="${2:-}"; shift 2 ;;
    --init) DO_INIT=1; shift ;;
    --status) STATUS_ONLY=1; shift ;;
    --pull-only) PULL_ONLY=1; shift ;;
    --skip-push) SKIP_PUSH=1; shift ;;
    --allow-empty) ALLOW_EMPTY=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -b|--branch) BRANCH="${2:-}"; shift 2 ;;
    -r|--repo) REPO_URL="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) err "Opção desconhecida: $1"; usage; exit 1 ;;
  esac
done

# Raiz do projeto = diretório pai de scripts/ ou cwd se .git / package.json existir
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -f "$SCRIPT_DIR/../package.json" ]]; then
  ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
elif [[ -f "./package.json" ]]; then
  ROOT="$(pwd)"
else
  ROOT="$(pwd)"
  warn "package.json não encontrado em $ROOT — continuando mesmo assim"
fi
cd "$ROOT"
log "Diretório do projeto: $ROOT"

# Dependência git
if ! command -v git >/dev/null 2>&1; then
  err "Git não está instalado. Instale: sudo apt install git"
  exit 1
fi

# --- Init se necessário ---
ensure_repo() {
  if [[ ! -d .git ]]; then
    if [[ $DO_INIT -eq 1 ]]; then
      log "Inicializando repositório git..."
      git init
      git branch -M "$BRANCH"
      ok "git init (branch $BRANCH)"
    else
      err "Não é um repositório git. Rode com --init na primeira vez."
      exit 1
    fi
  fi
}

configure_identity() {
  local name email
  name="$(git config user.name 2>/dev/null || true)"
  email="$(git config user.email 2>/dev/null || true)"
  if [[ -z "$name" ]]; then
    git config user.name "$DEFAULT_USER_NAME"
    ok "user.name = $DEFAULT_USER_NAME (local)"
  fi
  if [[ -z "$email" ]]; then
    git config user.email "$DEFAULT_USER_EMAIL"
    ok "user.email = $DEFAULT_USER_EMAIL (local)"
  fi
}

ensure_remote() {
  if git remote get-url origin >/dev/null 2>&1; then
    local current
    current="$(git remote get-url origin)"
    log "Remote origin: $current"
    if [[ -n "$REPO_URL" && "$current" != "$REPO_URL" && $DO_INIT -eq 1 ]]; then
      warn "Atualizando origin → $REPO_URL"
      git remote set-url origin "$REPO_URL"
    fi
  else
    log "Adicionando remote origin → $REPO_URL"
    git remote add origin "$REPO_URL"
    ok "origin configurado"
  fi
}

# URL de push com token se GIT_TOKEN estiver definido
push_url() {
  local url
  url="$(git remote get-url origin)"
  if [[ -n "${GIT_TOKEN:-}" ]]; then
    # https://github.com/user/repo.git → https://TOKEN@github.com/user/repo.git
    if [[ "$url" =~ ^https://github.com/ ]]; then
      echo "https://${GIT_TOKEN}@github.com/${url#https://github.com/}"
      return
    fi
  fi
  echo "$url"
}

show_status() {
  echo ""
  echo -e "${BOLD}=== Status Git ===${NC}"
  git status -sb || true
  echo ""
  echo -e "${BOLD}=== Remote ===${NC}"
  git remote -v || true
  echo ""
  echo -e "${BOLD}=== Últimos commits ===${NC}"
  git log --oneline -5 2>/dev/null || echo "(sem commits)"
  echo ""
}

ensure_repo
configure_identity
ensure_remote

if [[ $STATUS_ONLY -eq 1 ]]; then
  show_status
  exit 0
fi

# Garantir branch
current_branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")"
if [[ "$current_branch" == "HEAD" || -z "$current_branch" ]]; then
  git checkout -B "$BRANCH" 2>/dev/null || git branch -M "$BRANCH"
  current_branch="$BRANCH"
fi
if [[ "$current_branch" != "$BRANCH" ]]; then
  warn "Branch atual: $current_branch (alvo configurado: $BRANCH)"
fi

# Pull primeiro (evita divergência)
pull_remote() {
  log "Buscando remoto..."
  if [[ $DRY_RUN -eq 1 ]]; then
    log "[dry-run] git fetch origin"
    return 0
  fi
  if git ls-remote --exit-code origin "$BRANCH" >/dev/null 2>&1; then
    git fetch origin "$BRANCH" || warn "fetch falhou (rede ou auth)"
    if git rev-parse --verify "origin/$BRANCH" >/dev/null 2>&1; then
      log "Rebase em origin/$BRANCH..."
      if ! git pull --rebase origin "$BRANCH"; then
        err "Conflito no pull --rebase. Resolva manualmente e rode de novo."
        exit 1
      fi
      ok "Working tree alinhado com origin/$BRANCH"
    fi
  else
    warn "Branch $BRANCH ainda não existe no remoto (primeiro push)."
  fi
}

if [[ $PULL_ONLY -eq 1 ]]; then
  pull_remote
  show_status
  exit 0
fi

pull_remote

# Stage
log "Adicionando arquivos (respeitando .gitignore)..."
if [[ $DRY_RUN -eq 1 ]]; then
  git status -sb
  log "[dry-run] git add -A"
else
  git add -A
fi

# Há algo para commit?
if git diff --cached --quiet 2>/dev/null && git diff --quiet 2>/dev/null; then
  if [[ $ALLOW_EMPTY -eq 0 ]]; then
    ok "Nada para commitar — working tree limpa."
    if [[ $SKIP_PUSH -eq 0 ]]; then
      log "Enviando branch ao remoto mesmo assim (garantir up-to-date)..."
      if [[ $DRY_RUN -eq 1 ]]; then
        log "[dry-run] git push -u origin $BRANCH"
      else
        git push -u origin "$BRANCH" || warn "push sem mudanças locais falhou (ok se já sincronizado)"
      fi
    fi
    show_status
    exit 0
  fi
fi

# Mensagem de commit
if [[ -z "$COMMIT_MSG" ]]; then
  VERSION="$(grep -o '"version": *"[^"]*"' package.json 2>/dev/null | head -1 | cut -d'"' -f4 || echo "")"
  DATE_UTC="$(date -u +%Y-%m-%d)"
  if [[ -n "$VERSION" ]]; then
    COMMIT_MSG="chore: sync ERP Comercial v${VERSION} (${DATE_UTC})"
  else
    COMMIT_MSG="chore: sync projeto (${DATE_UTC})"
  fi
  if [[ -t 0 ]]; then
    echo -e "${YELLOW}Mensagem de commit:${NC} $COMMIT_MSG"
    read -r -p "Editar mensagem (Enter mantém): " CUSTOM || true
    if [[ -n "${CUSTOM:-}" ]]; then
      COMMIT_MSG="$CUSTOM"
    fi
  fi
fi

log "Commit: $COMMIT_MSG"
if [[ $DRY_RUN -eq 1 ]]; then
  log "[dry-run] git commit -m \"$COMMIT_MSG\""
else
  if [[ $ALLOW_EMPTY -eq 1 ]]; then
    git commit --allow-empty -m "$COMMIT_MSG"
  else
    git commit -m "$COMMIT_MSG"
  fi
  ok "Commit criado"
fi

# Push
if [[ $SKIP_PUSH -eq 1 ]]; then
  warn "Push ignorado (--skip-push)"
  show_status
  exit 0
fi

PUSH_TARGET="$(push_url)"
log "Push → origin $BRANCH"
if [[ $DRY_RUN -eq 1 ]]; then
  log "[dry-run] git push -u origin $BRANCH"
  exit 0
fi

if [[ -n "${GIT_TOKEN:-}" ]]; then
  # Push com token sem gravar o token no remote permanente
  git push "$PUSH_TARGET" "HEAD:refs/heads/$BRANCH" -u
else
  git push -u origin "$BRANCH"
fi

ok "Repositório sincronizado com o GitHub"
echo ""
echo -e "  Remote: ${BOLD}$(git remote get-url origin)${NC}"
echo -e "  Branch: ${BOLD}$BRANCH${NC}"
echo ""
show_status
