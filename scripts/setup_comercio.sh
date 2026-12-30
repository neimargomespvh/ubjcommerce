#!/usr/bin/env bash
# ==============================================================================
# SCRIPT DE IMPLANTAÇÃO MESTRE - ERP COMERCIAL MULTILOJA & PDV OFFLINE
# Arquitetura: Supabase PostgreSQL + GitHub + Tauri 2 Desktop + React 19 / Vite
# Autor: Engenharia de Sistemas Comerciais
# Versão: 2.0.0 Pro (Produção & Homologação)
# Compatibilidade: Linux Ubuntu (20.04 / 22.04 / 24.04 LTS), Debian 11/12
# ==============================================================================

set -Eeuo pipefail

# ------------------------------------------------------------------------------
# Configurações Globais & Cores ANSI
# ------------------------------------------------------------------------------
readonly SCRIPT_NAME="setup_comercio.sh"
readonly SCRIPT_VERSION="2.0.0-PRO"
readonly REPO_DEFAULT="https://github.com/neimargomespvh/comercio.git"
readonly REPO_SSH="git@github.com:neimargomespvh/comercio.git"

# Cores
readonly CLR_RESET=$'\033[0m'
readonly CLR_RED=$'\033[0;31m'
readonly CLR_GREEN=$'\033[0;32m'
readonly CLR_YELLOW=$'\033[1;33m'
readonly CLR_BLUE=$'\033[0;34m'
readonly CLR_PURPLE=$'\033[0;35m'
readonly CLR_CYAN=$'\033[0;36m'
readonly CLR_WHITE=$'\033[1;37m'
readonly CLR_GRAY=$'\033[0;90m'
readonly CLR_BOLD=$'\033[1m'

# ------------------------------------------------------------------------------
# Funções de Logging e Formatação
# ------------------------------------------------------------------------------
log_info() {
    echo -e "${CLR_BLUE}[INFO]${CLR_RESET} $1"
}

log_success() {
    echo -e "${CLR_GREEN}${CLR_BOLD}[SUCESSO]${CLR_RESET} $1"
}

log_warn() {
    echo -e "${CLR_YELLOW}${CLR_BOLD}[AVISO]${CLR_RESET} $1"
}

log_error() {
    echo -e "${CLR_RED}${CLR_BOLD}[ERRO]${CLR_RESET} $1" >&2
}

log_step() {
    echo -e "\n${CLR_CYAN}${CLR_BOLD}===> PASSO [$1/7]: $2${CLR_RESET}"
}

print_header() {
    clear || true
    echo -e "${CLR_CYAN}${CLR_BOLD}"
    cat << "BANNER"
  ███████╗██████╗ ██████╗      ██████╗ ██████╗ ███╗   ███╗███████╗██████╗  ██████╗██╗ ██████╗ 
  ██╔════╝██╔══██╗██╔══██╗    ██╔════╝██╔═══██╗████╗ ████║██╔════╝██╔══██╗██╔════╝██║██╔═══██╗
  █████╗  ██████╔╝██████╔╝    ██║     ██║   ██║██╔████╔██║█████╗  ██████╔╝██║     ██║██║   ██║
  ██╔══╝  ██╔══██╗██╔═══╝     ██║     ██║   ██║██║╚██╔╝██║██╔══╝  ██╔══██╗██║     ██║██║   ██║
  ███████╗██║  ██║██║         ╚██████╗╚██████╔╝██║ ╚═╝ ██║███████╗██║  ██║╚██████╗██║╚██████╔╝
  ╚══════╝╚═╝  ╚═╝╚═╝          ╚═════╝ ╚═════╝ ╚═╝     ╚═╝╚══════╝╚═╝  ╚═╝ ╚═════╝╚═╝ ╚═════╝ 
BANNER
    echo -e "${CLR_RESET}"
    echo -e "${CLR_WHITE}${CLR_BOLD}  Assistente de Instalação, Migração Supabase & Sincronização GitHub${CLR_RESET}"
    echo -e "${CLR_GRAY}  Versão: ${SCRIPT_VERSION} · Repositório: github.com/neimargomespvh/comercio${CLR_RESET}"
    echo -e "${CLR_CYAN}--------------------------------------------------------------------------------${CLR_RESET}\n"
}

# Tratamento de Erros Robusto com Traps
error_handler() {
    local line_no=$1
    local err_code=$2
    local last_command=$3
    log_error "Ocorreu uma falha no script!"
    log_error "Linha: $line_no | Código de Saída: $err_code"
    log_error "Comando que falhou: '$last_command'"
    echo -e "\n${CLR_YELLOW}Dica: Se o erro for de permissão, execute com um usuário com privilégios sudo.${CLR_RESET}"
    exit "$err_code"
}
trap 'error_handler ${LINENO} $? "$BASH_COMMAND"' ERR

# ------------------------------------------------------------------------------
# 1. Checagem do Ambiente Operacional (Linux / Ubuntu)
# ------------------------------------------------------------------------------
step_check_system() {
    log_step "1" "Verificação do Sistema Operacional & Recursos"

    if [[ "$(uname)" != "Linux" ]]; then
        log_error "Este instalador foi desenvolvido exclusivamente para ambientes Linux (Ubuntu/Debian)."
        exit 1
    fi

    local os_name="Desconhecido"
    if [ -f /etc/os-release ]; then
        # shellcheck disable=SC1091
        source /etc/os-release
        os_name="${NAME:-Linux} ${VERSION_ID:-}"
    fi

    local arch
    arch="$(uname -m)"
    log_info "Sistema Operacional detectado: ${CLR_BOLD}${os_name} (${arch})${CLR_RESET}"

    # Checar privilégios sudo
    if command -v sudo >/dev/null 2>&1; then
        log_info "Verificando privilégios de administrador (sudo)..."
        sudo -v || {
            log_error "Privilégios de sudo são necessários para instalar dependências do sistema."
            exit 1
        }
    fi

    # Pacotes básicos necessários
    log_info "Instalando utilitários essenciais via apt..."
    local pkgs_to_install=()
    for pkg in git curl jq build-essential tar gzip; do
        if ! dpkg -s "$pkg" >/dev/null 2>&1; then
            pkgs_to_install+=("$pkg")
        fi
    done

    if [ ${#pkgs_to_install[@]} -gt 0 ]; then
        log_info "Instalando pacotes ausentes: ${pkgs_to_install[*]}"
        sudo apt-get update -qq
        sudo apt-get install -y -qq "${pkgs_to_install[@]}"
    fi

    log_success "Recursos essenciais do sistema verificados com sucesso!"
}

# ------------------------------------------------------------------------------
# 2. Configuração do Node.js 20 LTS & npm
# ------------------------------------------------------------------------------
step_setup_node() {
    log_step "2" "Verificação do Motor Node.js & npm"

    local need_install=false
    if command -v node >/dev/null 2>&1; then
        local current_ver
        current_ver=$(node -v | sed 's/v//' | cut -d'.' -f1)
        if [ "$current_ver" -ge 18 ]; then
            log_success "Node.js $(node -v) e npm $(npm -v) já atendem aos requisitos (>= 18 LTS)."
        else
            log_warn "Node.js instalado ($(node -v)) está abaixo da versão 18 LTS."
            need_install=true
        fi
    else
        log_warn "Node.js não foi encontrado no sistema."
        need_install=true
    fi

    if [ "$need_install" = true ]; then
        log_info "Instalando Node.js 20 LTS via repositório oficial NodeSource..."
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - -qq
        sudo apt-get install -y -qq nodejs
        log_success "Node.js $(node -v) e npm $(npm -v) instalados com sucesso!"
    fi
}

# ------------------------------------------------------------------------------
# 3. Importação e Preparação dos Arquivos do Projeto
# ------------------------------------------------------------------------------
step_setup_files() {
    log_step "3" "Preparação dos Arquivos do ERP Comercio"

    local current_dir
    current_dir="$(pwd)"
    log_info "Diretório de trabalho atual: ${CLR_BOLD}${current_dir}${CLR_RESET}"

    # Caso 1: O usuário já está dentro da pasta com os arquivos (package.json e src presentes)
    if [ -f "package.json" ] && [ -d "src" ]; then
        log_success "Arquivos do ERP já detectados na pasta atual."
        return 0
    fi

    # Caso 2: Verificar se existe o arquivo comercio.tar.gz baixado pelo navegador
    local possible_downloads=(
        "$HOME/Downloads/comercio.zip"
        "$current_dir/comercio.zip"
        "$HOME/Downloads/comercio.tar.gz"
        "$current_dir/comercio.tar.gz"
        "$HOME/Downloads/comercio-project.tar.gz"
    )

    local found_archive=""
    for arch in "${possible_downloads[@]}"; do
        if [ -f "$arch" ]; then
            found_archive="$arch"
            break
        fi
    done

    if [ -n "$found_archive" ]; then
        log_info "Pacote completo do projeto localizado em: ${CLR_BOLD}${found_archive}${CLR_RESET}"
        log_info "Descompactando arquivos no diretório atual..."
        if [[ "$found_archive" == *.zip ]]; then
            unzip -q -o "$found_archive" -d "$current_dir"
        else
            tar -xf "$found_archive" -C "$current_dir" 2>/dev/null || tar -xzf "$found_archive" -C "$current_dir"
        fi
        log_success "Arquivos descompactados com sucesso!"
        return 0
    fi

    # Caso 3: Verificar se o repositório GitHub já tem os arquivos
    log_info "Verificando se o repositório remoto contém os arquivos..."
    if git clone --depth 1 "$REPO_DEFAULT" temp_checkout 2>/dev/null && [ -f "temp_checkout/package.json" ]; then
        log_info "Clonando arquivos do repositório remoto..."
        cp -rn temp_checkout/* temp_checkout/.* . 2>/dev/null || true
        rm -rf temp_checkout
        log_success "Arquivos baixados do GitHub com sucesso!"
        return 0
    else
        rm -rf temp_checkout 2>/dev/null || true
    fi

    # Caso 4: Se não encontrou pacote nem arquivos remotos, avisa com clareza
    log_warn "A pasta atual não contém os arquivos do projeto."
    echo -e "${CLR_YELLOW}Dica Master: Baixe o arquivo ${CLR_BOLD}comercio.tar.gz${CLR_RESET}${CLR_YELLOW} com 1 clique pela aba 'Arquitetura & Desktop' no navegador onde o ERP está aberto e mova para sua pasta ~/Downloads.${CLR_RESET}"
    read -p "Deseja que o script crie a estrutura de diretórios e aguarde? [S/n]: " wait_choice
    wait_choice=${wait_choice:-S}
    if [[ "$wait_choice" =~ ^[Ss]$ ]]; then
        mkdir -p src/components src/services src/types supabase/migrations scripts public
        log_info "Estrutura básica criada."
    fi
}

# ------------------------------------------------------------------------------
# 4. Instalação das Dependências npm
# ------------------------------------------------------------------------------
step_install_dependencies() {
    log_step "4" "Instalação de Dependências Node.js"

    if [ -f "package.json" ]; then
        log_info "Executando 'npm install' das dependências de produção e desenvolvimento..."
        npm install --silent
        log_success "Todas as dependências npm foram instaladas com sucesso!"
    else
        log_warn "package.json não encontrado. Pulando etapa de npm install."
    fi
}

# ------------------------------------------------------------------------------
# 5. Configuração do Supabase (PostgreSQL, Auth e RLS)
# ------------------------------------------------------------------------------
step_setup_supabase() {
    log_step "5" "Configuração do Banco de Dados Supabase (PostgreSQL & RLS)"

    echo -e "O ERP opera com Supabase como banco PostgreSQL central online e sincronização outbox."
    echo -e "${CLR_WHITE}Deseja configurar a conexão com o Supabase agora?${CLR_RESET}"
    read -p "[S/n]: " setup_sb
    setup_sb=${setup_sb:-S}

    if [[ "$setup_sb" =~ ^[Ss]$ ]]; then
        echo -e "\n${CLR_CYAN}--- Dados de Conexão Supabase ---${CLR_RESET}"
        read -p "1. Project URL (ex: https://seu-projeto.supabase.co): " sb_url
        read -p "2. Chave Publishable / Anon (sb_publishable_...): " sb_key
        read -p "3. Reference ID do Projeto (ex: vkmjrlwxxsogxpmzbfye) [opcional]: " sb_ref

        # Salvar .env.local seguro
        cat << EOF > .env.local
# Configuração Local do Supabase - Gerada por setup_comercio.sh
VITE_SUPABASE_URL=${sb_url}
VITE_SUPABASE_PUBLISHABLE_KEY=${sb_key}
EOF
        chmod 600 .env.local
        log_success "Arquivo .env.local gerado e protegido (permissão 600)!"

        # Verificar ou instalar Supabase CLI
        if ! command -v supabase >/dev/null 2>&1; then
            log_info "Instalando Supabase CLI globalmente..."
            sudo npm install -g supabase --silent 2>/dev/null || npm install -g supabase --silent
        fi

        # Link e Push da Migração
        if [ -n "$sb_ref" ] && command -v supabase >/dev/null 2>&1; then
            echo -e "\n${CLR_CYAN}Deseja vincular o projeto e executar as migrações SQL no banco remoto agora?${CLR_RESET}"
            read -p "[S/n]: " run_mig
            run_mig=${run_mig:-S}
            if [[ "$run_mig" =~ ^[Ss]$ ]]; then
                log_info "Conectando ao projeto Supabase ($sb_ref)..."
                supabase link --project-ref "$sb_ref" || log_warn "Não foi possível vincular automaticamente via CLI."

                log_info "Enviando migrações (schema, tabelas, RLS e triggers)..."
                supabase db push || {
                    log_warn "O envio direto via CLI pode requerer login interativo."
                    log_info "O arquivo SQL completo está salvo em: ${CLR_BOLD}supabase/migrations/20261106000001_initial_schema.sql${CLR_RESET}"
                    log_info "Você pode copiá-lo e colar no SQL Editor do painel Supabase a qualquer momento."
                }
            fi
        fi
    else
        log_info "Configuração do Supabase ignorada. Você pode preencher o .env.local manualmente."
    fi
}

# ------------------------------------------------------------------------------
# 6. Dependências do Tauri 2 para Desktop Linux (Opcional)
# ------------------------------------------------------------------------------
step_setup_desktop_tauri() {
    log_step "6" "Bibliotecas do Desktop Tauri 2 para Linux (.deb / AppImage)"

    echo -e "O aplicativo desktop de frente de caixa utiliza Tauri 2 (Rust + WebKitGTK)."
    read -p "Deseja instalar as bibliotecas do sistema para compilar o .deb no Ubuntu? [s/N]: " install_tauri
    install_tauri=${install_tauri:-N}

    if [[ "$install_tauri" =~ ^[Ss]$ ]]; then
        log_info "Instalando bibliotecas C/WebKit para compilação desktop..."
        sudo apt-get update -qq
        sudo apt-get install -y -qq \
            libwebkit2gtk-4.1-dev \
            build-essential \
            curl \
            wget \
            file \
            libxdo-dev \
            libssl-dev \
            libayatana-appindicator3-dev \
            librsvg2-dev
        log_success "Bibliotecas do Tauri instaladas com sucesso!"
    else
        log_info "Instalação das bibliotecas desktop ignorada."
    fi
}

# ------------------------------------------------------------------------------
# 7. Sincronização e Push com o Repositório GitHub
# ------------------------------------------------------------------------------
step_setup_git_sync() {
    log_step "7" "Versionamento & Atualização do Repositório GitHub"

    log_info "Configurando repositório Git local..."
    if [ ! -d ".git" ]; then
        git init
    fi

    # Configuração de usuário Git
    local current_user current_email
    current_user="$(git config user.name || true)"
    current_email="$(git config user.email || true)"

    if [ -z "$current_user" ]; then
        git config user.name "Neimar Gomes"
    fi
    if [ -z "$current_email" ]; then
        git config user.email "neimargomespvh@gmail.com"
    fi

    # Definir branch padrão main
    git branch -M main 2>/dev/null || true

    # Configurar remote
    if ! git remote | grep -q "origin"; then
        git remote add origin "$REPO_DEFAULT"
    else
        git remote set-url origin "$REPO_DEFAULT"
    fi
    log_info "Remote origin: ${CLR_BOLD}$(git remote get-url origin)${CLR_RESET}"

    echo -e "\n${CLR_WHITE}Deseja adicionar todos os arquivos, criar commit e enviar (git push) para o GitHub?${CLR_RESET}"
    read -p "[S/n]: " push_choice
    push_choice=${push_choice:-S}

    if [[ "$push_choice" =~ ^[Ss]$ ]]; then
        log_info "Criando commit dos arquivos..."
        git add -A
        git commit -m "feat(erp): implantacao completa erp multiloja, pdv offline, migrations supabase e tauri desktop" 2>/dev/null || {
            log_info "Nenhuma alteração pendente para commit."
        }

        echo -e "\n${CLR_CYAN}Método de Envio para o GitHub:${CLR_RESET}"
        echo "1) HTTPS padrão (solicitará Personal Access Token do GitHub)"
        echo "2) SSH (git@github.com:... usando sua chave ~/.ssh/id_ed25519 ou id_rsa)"
        read -p "Escolha a opção [1/2]: " auth_method
        auth_method=${auth_method:-1}

        if [ "$auth_method" = "2" ]; then
            git remote set-url origin "$REPO_SSH"
            log_info "Remote atualizado para SSH: $REPO_SSH"
        fi

        log_info "Executando 'git push -u origin main'..."
        if git push -u origin main; then
            log_success "Repositório GitHub atualizado com sucesso!"
        else
            log_warn "O push automático não foi concluído devido à autenticação pendente do GitHub."
            echo -e "${CLR_YELLOW}Para enviar manualmente a qualquer momento, execute:${CLR_RESET}"
            echo -e "  ${CLR_BOLD}git push -u origin main${CLR_RESET}"
        fi
    fi
}

# ------------------------------------------------------------------------------
# Resumo Final & Inicialização
# ------------------------------------------------------------------------------
print_summary() {
    echo -e "\n${CLR_GREEN}${CLR_BOLD}================================================================================${CLR_RESET}"
    echo -e "${CLR_GREEN}${CLR_BOLD}               IMPLANTAÇÃO MESTRE FINALIZADA COM SUCESSO! 🚀                   ${CLR_RESET}"
    echo -e "${CLR_GREEN}${CLR_BOLD}================================================================================${CLR_RESET}"
    echo -e "Diretório local:           ${CLR_WHITE}${CLR_BOLD}$(pwd)${CLR_RESET}"
    echo -e "Script de Migração SQL:    ${CLR_WHITE}supabase/migrations/20261106000001_initial_schema.sql${CLR_RESET}"
    echo -e "Repositório Oficial:       ${CLR_WHITE}github.com/neimargomespvh/comercio${NC}"
    echo -e "Configuração de Ambiente:  ${CLR_WHITE}.env.local${CLR_RESET}"
    echo -e "\n${CLR_CYAN}${CLR_BOLD}Comandos Rápidos Disponíveis:${CLR_RESET}"
    echo -e "  1. Iniciar Servidor Web:   ${CLR_BOLD}npm run dev${CLR_RESET}   (acesso em http://localhost:3000)"
    echo -e "  2. Compilar para Produção: ${CLR_BOLD}npm run build${CLR_RESET}"
    echo -e "  3. Gerar Instalador Linux: ${CLR_BOLD}npm run tauri build -- --bundles deb${CLR_RESET}"
    echo -e "  4. Status de Sync Offline: Painel web -> Aba 'Sincronização & Supabase'"
    echo -e "${CLR_CYAN}================================================================================${CLR_RESET}\n"

    read -p "Deseja iniciar o ERP em modo de desenvolvimento agora? [S/n]: " start_dev
    start_dev=${start_dev:-S}
    if [[ "$start_dev" =~ ^[Ss]$ ]]; then
        log_info "Iniciando ERP na porta 3000..."
        npm run dev
    fi
}

# ------------------------------------------------------------------------------
# Execução Principal do Pipeline
# ------------------------------------------------------------------------------
main() {
    print_header
    step_check_system
    step_setup_node
    step_setup_files
    step_install_dependencies
    step_setup_supabase
    step_setup_desktop_tauri
    step_setup_git_sync
    print_summary
}

main "$@"
