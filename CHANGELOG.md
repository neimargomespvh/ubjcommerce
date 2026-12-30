# Changelog

## 1.8.6 — 2026-12-30

### Revenda, sidebar caixa e deploy
- Painel **Emissão de chaves (revenda)** em Empresas & Contrato (histórico local + CSV)
- E2E: troca real Master → Caixa na Navbar e abas filtradas
- E2E: geração de chave no issuer
- `vercel.json` (SPA rewrite + headers)
- `scripts/deploy_edge_functions.sh` + `docs/DEPLOY-PRODUCAO.md` atualizado
- `supabase/functions/README.md`

## 1.8.5 — 2026-12-30

### Contingência, permissões e chave de produto
- E2E contingência NFC-e (offline + justificativa mínima)
- Testes unitários de permissão por perfil (caixa, vendedor, overrides)
- Ativação comercial por **chave de produto** `UBJ-1Y-AAAAMMDD-XXXXXXXX`
- UI: `LicenseActivationPanel` na tela de bloqueio e em Empresas & Contrato
- Hooks DEV: `__fiscal`, `__license`, `__permissions`

## 1.8.4 — 2026-12-30

### Ciclo E2E + onboarding UX
- E2E: bloqueio de licença (vencido → renovar Master) e outbox/sync (demo + offline)
- Hooks DEV: `window.__erpStorage` / `window.__syncEngine` para testes
- Onboarding: barra de progresso %, máscara CNPJ, Enter para avançar, “Usar padrões e entrar”
- `data-testid` em LicenseBlockScreen e SyncCenter

## 1.8.3 — 2026-12-30

### Semana 3+ — E2E e onboarding nuvem
- Playwright E2E: login Master → PDV → venda dinheiro → cupom (`e2e/pdv.spec.ts`)
- `data-testid` em login, troca de senha, sidebar, POS e onboarding
- Onboarding: passo **Supabase** (URL + anon key) com opção “só local”
- Scripts: `npm run test:e2e`

## 1.8.2 — 2026-12-30

### Semana 3 — confiança comercial
- Testes unitários (Vitest): outbox/idempotência, PIN hash, licença, backup round-trip
- Backup/restore JSON (`backupService` + UI no Centro de Sync)
- Onboarding wizard (empresa, filial, Master) no primeiro uso
- Checklist `docs/HOMOLOGACAO-FISCAL.md` (NFC-e homologação)
- CI executa `npm test`

## 1.8.1 — 2026-12-29

### Semana 2 — operação comercial
- Edge Function `fiscal-proxy` (Focus NFe + Nuvem Fiscal com secrets no servidor)
- Edge Function `license-check` + migration `company_licenses`
- Cliente: merge de licença servidor (`getLicenseStatusMerged` / `refreshLicenseFromServer`)
- Cliente fiscal: rotas compatíveis com `.../functions/v1/fiscal-proxy`
- Script `scripts/apply_migrations.sh`
- CI GitHub Actions (lint + build)
- Guia `docs/DEPLOY-PRODUCAO.md`


## 1.8.0 — 2026-12-29

### Segurança comercial (Semana 1)
- Corrige bug crítico: sessão local era apagada imediatamente após o login (`persistLocalSession`)
- Hash de PIN/senha local (`h1:` + SHA-256) com migração automática do texto legado
- `signUp` público desabilitado — apenas Master cria usuários
- Tokens fiscais `VITE_*` ignorados em build de produção; aviso se não houver proxy
- `LICENSE` proprietária e `PRIVACY.md` (LGPD)
- `.env.example` atualizado (proxy fiscal obrigatório em produção)
- Versões alinhadas (package, metadata, docs) em **1.8.0**

### Já presente nesta linha
- Integração fiscal Focus NFe / Nuvem Fiscal + contingência
- Licença/contrato por empresa (UI + Edge license-check)
- Auditoria, permissões, PWA, sync Outbox + Supabase RLS

## 1.6.2 — 2026-11-07

### Ferramentas
- Script `criar_repo_github.sh`: cria o repositório no GitHub (gh CLI ou API + token) e publica o código
- Atualiza documentação `README_GITHUB.md`

## 1.6.1 — 2026-11-07

### Ferramentas
- Script `scripts/sync_github.sh` para sincronizar/atualizar o projeto no GitHub
- Documentação `scripts/README_GITHUB.md` (token, SSH, gh CLI)
- Cópia `sync_github.sh` na raiz do projeto

## 1.6.0 — Dashboard de auditoria
## 1.5.0 — Auditoria e logs
## 1.4.0 — Usuários e permissões
## 1.3.0 — PWA + RLS
## 1.2.0 — Auth + IndexedDB
## 1.1.0 — Sync Outbox
