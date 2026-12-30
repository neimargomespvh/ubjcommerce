# UbjCommerce — ERP Comercial Multiloja & PDV Offline

Sistema ERP modular para varejo e atacado brasileiro, com **frente de caixa (PDV) de alta velocidade**, operação **offline-first** (padrão Outbox) e backend **Supabase PostgreSQL** com **RLS multiempresa**.

**Versão: 1.8.4**  
**Repositório:** https://github.com/neimargomespvh/ubjcommerce

## Funcionalidades

- **PDV** — abertura/fechamento de caixa, vendas rápidas, múltiplas formas de pagamento, recibo térmico
- **Produtos & Estoque** — SKU, código de barras, NCM/CFOP/CSOSN, movimentações, multi-depósito
- **Vendas & Compras** — pedidos, histórico, sincronização
- **Clientes / Fornecedores** — crédito, saldos
- **Financeiro** — contas a pagar/receber
- **Fiscal** — NFC-e via Focus NFe / Nuvem Fiscal + contingência offline
- **Centro de Sync** — fila Outbox, retry, status online/offline
- **Multiloja** — empresa → filiais → depósitos
- **Auditoria & permissões** — matriz por função, logs locais
- **Licença/contrato** — aviso e bloqueio por vencimento (UI; validação server-side planejada)

## Stack

| Camada | Tecnologia |
|--------|------------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Backend | Supabase (PostgreSQL + Auth + RLS) |
| Offline | IndexedDB + cache memória + Outbox |
| Auth | Supabase Auth + login local (PIN com hash) |
| PWA | Manifest + Service Worker |
| Fiscal | Focus NFe / Nuvem Fiscal (proxy em produção) |

## Pré-requisitos

- Node.js **20+**
- Conta [Supabase](https://supabase.com) (opcional para modo 100% local)
- Git (opcional)

## Instalação rápida

```bash
# 1. Clone
git clone https://github.com/neimargomespvh/ubjcommerce.git
cd ubjcommerce

# 2. Dependências
npm install

# 3. Ambiente
cp .env.example .env.local
# Edite VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY

# 4. Migrations (SQL Editor do Supabase, nesta ordem)
#   supabase/migrations/20261106000001_initial_schema.sql
#   supabase/migrations/20261106000002_rls_hardening.sql
#   supabase/migrations/20261106000003_user_roles_note.sql
#   supabase/migrations/20261106000004_audit_logs.sql
#   supabase/migrations/20261128000005_rls_privilege_hardening.sql

# 5. Dev
npm run dev
# http://localhost:3000
```

### Primeiro acesso (Master)

| Campo | Valor |
|-------|--------|
| E-mail | `admin@ubjcommerce.com` |
| Senha inicial | `CHANGE_ME_ON_FIRST_LOGIN` |

O app **obriga a troca de senha** no primeiro login. Cadastro público está **desabilitado**.

### Variáveis de ambiente

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_FISCAL_PROXY_URL=https://seu-proxy.exemplo.com
VITE_FISCAL_PROVIDER=simulated
```

Em **produção**, não use `VITE_FOCUSNFE_TOKEN` / `VITE_NUVEMFISCAL_CLIENT_SECRET` no frontend — configure um **proxy** e a aba Fiscal.

No painel Supabase Auth: desative **Enable sign ups** (cadastro público).

## Ciclo 1.8.4

- E2E licença (`e2e/license.spec.ts`) e outbox (`e2e/outbox.spec.ts`)
- Onboarding: progresso %, máscara CNPJ, Enter, “Usar padrões”
- Hooks DEV `__erpStorage` / `__syncEngine`

## Semana 3+ (1.8.3)

- `npm run test:e2e` — Playwright (PDV ponta a ponta)
- Onboarding com configuração opcional do Supabase

## Semana 3 (1.8.2)

- `npm test` — testes de outbox, hash, backup e licença
- Backup local na aba **Sincronização**
- Wizard de onboarding no primeiro acesso
- Homologação NFC-e: `docs/HOMOLOGACAO-FISCAL.md`

## Produção (1.8.1+)

- Proxy fiscal: `VITE_FISCAL_PROXY_URL=https://<ref>.supabase.co/functions/v1/fiscal-proxy`
- Deploy functions: `supabase functions deploy fiscal-proxy license-check`
- Migrations: `./scripts/apply_migrations.sh` (inclui `company_licenses`)
- Guia completo: `docs/DEPLOY-PRODUCAO.md`
- CI: `.github/workflows/ci.yml`

## Segurança (1.8.0+)

- Sessão local corrigida (não é mais apagada no login)
- PIN/senha local com hash `h1:` (SHA-256 + pepper); legado migrado no login
- `signUp` bloqueado no código
- Tokens fiscais de env ignorados no build de produção
- Ver `LICENSE` e `PRIVACY.md` (LGPD)

## Produção

```bash
npm run build
# Sirva dist/ em HTTPS (Nginx, Cloudflare Pages, Vercel, etc.)
```

1. Use apenas a **anon key** no frontend  
2. Mantenha RLS ativo  
3. CORS do Supabase só para o domínio de produção  
4. `VITE_FISCAL_PROXY_URL` obrigatório se emitir NFC-e real  
5. Monitore `sync_receipts` e a fila outbox  

## Scripts npm

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Desenvolvimento (porta 3000) |
| `npm run build` | Typecheck + build |
| `npm run preview` | Preview do build |
| `npm run lint` | TypeScript (`tsc --noEmit`) |

## Licença

Software **proprietário**. Ver arquivo `LICENSE`. Uso comercial conforme contrato com o autor.

## Privacidade

Ver `PRIVACY.md` (orientações LGPD para o controlador/cliente).
