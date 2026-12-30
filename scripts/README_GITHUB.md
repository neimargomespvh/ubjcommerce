# GitHub — Criar repositório e sincronizar

## Scripts

| Arquivo | Função |
|---------|--------|
| `criar_repo_github.sh` | **Cria** o repo no GitHub (se não existir) + commit + push |
| `sync_github.sh` | Só sincroniza (commit/push) em repo já existente |

## 1. Criar repositório e publicar (recomendado)

```bash
chmod +x criar_repo_github.sh

# Autenticar (escolha uma forma)
gh auth login
# ou
export GIT_TOKEN=ghp_seu_personal_access_token

# Na pasta do projeto (ou passe --dir)
./criar_repo_github.sh --name comercio --private

# Público, com mensagem
./criar_repo_github.sh --name comercio-erp --public -m "feat: ERP Comercial v1.6.1"

# Já existe no GitHub — só atualizar
./criar_repo_github.sh --update-only -m "chore: sync"
```

### Opções principais

```
--name NAME       Nome do repo (padrão: comercio)
--owner USER      Usuário/org (padrão: neimargomespvh)
--public          Repo público
--private         Repo privado (padrão)
--update-only     Não cria; só commit + push
--dir PATH        Pasta do projeto
-m "mensagem"     Mensagem do commit
--dry-run         Simula
--force-push      push --force-with-lease
```

## 2. Só sincronizar (repo já criado)

```bash
chmod +x sync_github.sh
./sync_github.sh --init -m "feat: primeira publicação"
./sync_github.sh -m "chore: atualização"
```

## Autenticação

### GitHub CLI
```bash
gh auth login
./criar_repo_github.sh --name comercio
```

### Personal Access Token
1. GitHub → Settings → Developer settings → Fine-grained ou classic token  
2. Escopos: `repo` (classic) ou Contents + Administration (fine-grained)  
3. Use:
```bash
export GIT_TOKEN=ghp_...
./criar_repo_github.sh --name comercio
```

### SSH (após o repo existir)
```bash
git remote set-url origin git@github.com:neimargomespvh/comercio.git
./criar_repo_github.sh --update-only
```

## O que é enviado

O script respeita `.gitignore`:
- **Não** sobe: `node_modules/`, `.env`, `.env.local`, `dist/`
- **Sobe**: código-fonte, migrations, scripts, README

## URL padrão

- https://github.com/neimargomespvh/comercio
