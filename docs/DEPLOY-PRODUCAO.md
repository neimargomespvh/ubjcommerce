# Deploy em produção — UbjCommerce 1.8.6

## Visão geral

| Camada | Tecnologia | Observação |
|--------|------------|------------|
| Front (PWA) | Vite → estático HTTPS | Vercel / Cloudflare / Nginx |
| Backend fiscal / licença | Supabase Edge Functions | Tokens **nunca** no browser em prod |
| Dados multi-loja | Supabase Postgres + RLS | Migrations em `supabase/migrations/` |
| Offline local | IndexedDB | Continua funcionando sem nuvem |

## 1. Variáveis (`.env.local` / Vercel Environment Variables)

```bash
# Obrigatório para sync / OAuth / licença server
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...

# Proxy fiscal (Edge Function) — obrigatório em produção se emitir NFC-e real
VITE_FISCAL_PROXY_URL=https://xxxx.supabase.co/functions/v1/fiscal-proxy
VITE_FISCAL_PROVIDER=focusnfe   # ou nuvemfiscal

# Opcional: forçar homologação no front
# VITE_FISCAL_ENVIRONMENT=homologacao
```

**Não** coloque `service_role`, token Focus ou client_secret da Nuvem Fiscal no front.

## 2. Build local

```bash
cp .env.example .env.local
# edite as variáveis

npm ci
npm run build
# saída: dist/
```

## 3. Vercel (recomendado)

1. Importe o repositório GitHub `ubjcommerce`.
2. Framework preset: **Vite** (ou use o `vercel.json` do repo).
3. Environment Variables: as mesmas do `.env.local`.
4. Deploy:

```bash
npm i -g vercel
vercel login
vercel --prod
```

SPA: o `vercel.json` já faz rewrite para `index.html` e headers básicos de segurança.

### Checklist pós-deploy Vercel

- [ ] HTTPS ativo
- [ ] Abre login sem 404 em rotas profundas (F5 em `/`)
- [ ] Service Worker / PWA (manifest em `/manifest.webmanifest`)
- [ ] Console sem erro de CORS nas Edge Functions

## 4. Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`
- Variáveis: mesmas `VITE_*`

## 5. Nginx

```nginx
server {
  listen 443 ssl http2;
  server_name erp.seudominio.com;
  root /var/www/ubjcommerce/dist;
  index index.html;

  location /assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

## 6. Supabase — migrations e Edge Functions

```bash
# CLI
npm i -g supabase
supabase login
supabase link --project-ref SEU_PROJECT_REF

# SQL
./scripts/apply_migrations.sh
# ou: supabase db push

# Functions
./scripts/deploy_edge_functions.sh
```

### Secrets das functions

```bash
supabase secrets set \
  FOCUSNFE_TOKEN=... \
  NUVEM_CLIENT_ID=... \
  NUVEM_CLIENT_SECRET=...
```

`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já vêm no runtime das functions.

### Tabelas de licença

Migration `20261229000006_licenses.sql` → tabela `company_licenses` usada por `license-check`.

## 7. Homologação rápida

1. Login Master → onboarding (ou padrões)
2. **Empresas & Contrato** → emitir chave de teste → ativar
3. PDV venda dinheiro (E2E: `npm run test:e2e`)
4. Fiscal: modo homologação + proxy
5. Sync Center: teste de conexão Supabase

## 8. Segurança comercial

- Token GitHub / PAT: nunca no remote URL (`git remote -v` limpo)
- Chaves de produto: emitidas no painel Master; checksum amarra ao CNPJ
- PIN local com hash `h1:`; senha bootstrap obrigatória na 1ª entrada
- CORS das Edge Functions: ajuste `Access-Control-Allow-Origin` para o domínio do front em produção endurecida

## 9. Comandos úteis

```bash
npm test              # unitários
npm run test:e2e      # Playwright
npm run build
./scripts/deploy_edge_functions.sh
./subir_github.sh --repo-only "deploy notes"
```
