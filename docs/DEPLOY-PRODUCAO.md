# Deploy em produção — UbjCommerce 1.8.1

## 1. Build

```bash
cp .env.example .env.local
# Preencha:
# VITE_SUPABASE_URL=
# VITE_SUPABASE_ANON_KEY=
# VITE_FISCAL_PROXY_URL=https://<PROJECT>.supabase.co/functions/v1/fiscal-proxy
# VITE_FISCAL_PROVIDER=focusnfe   # ou nuvemfiscal

npm ci
npm run build
# artefato: dist/
```

## 2. Hospedagem estática (HTTPS obrigatório)

### Vercel

```bash
npx vercel --prod
```

Framework preset: Vite. Output: `dist`.

### Cloudflare Pages

Build command: `npm run build`  
Output directory: `dist`

### Nginx

```nginx
server {
  listen 443 ssl http2;
  server_name erp.seudominio.com;
  root /var/www/ubjcommerce/dist;
  index index.html;

  # SPA
  location / {
    try_files $uri $uri/ /index.html;
  }

  add_header X-Frame-Options DENY;
  add_header X-Content-Type-Options nosniff;
  add_header Referrer-Policy strict-origin-when-cross-origin;
  add_header Content-Security-Policy "default-src 'self'; connect-src 'self' https://*.supabase.co https://api.focusnfe.com.br https://homologacao.focusnfe.com.br https://api.nuvemfiscal.com.br https://api.sandbox.nuvemfiscal.com.br https://auth.nuvemfiscal.com.br; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self';" always;
}
```

## 3. Supabase

1. Rode as migrations: `./scripts/apply_migrations.sh`
2. Authentication → desative **Enable sign ups**
3. URL Configuration → Site URL = `https://erp.seudominio.com`
4. API → CORS / allowed origins = domínio de produção

### Edge Functions

```bash
supabase functions deploy fiscal-proxy
supabase functions deploy license-check

# Secrets
supabase secrets set FOCUSNFE_TOKEN=...
supabase secrets set NUVEMFISCAL_CLIENT_ID=...
supabase secrets set NUVEMFISCAL_CLIENT_SECRET=...
# opcional:
# supabase secrets set NUVEMFISCAL_TOKEN=...
```

### Licença server-side

Inserir registro (SQL Editor, service role):

```sql
INSERT INTO public.company_licenses (
  company_id, company_key, status, contract_start, contract_end, plan_code
) VALUES (
  'comp_01',
  '18452923000144',  -- CNPJ só dígitos ou chave combinada
  'active',
  CURRENT_DATE,
  CURRENT_DATE + 365,
  'standard'
);
```

O app chama `license-check` após login e **bloqueia** se `enforce=true` e `level=blocked`.

## 4. Checklist go-live

- [ ] HTTPS ativo  
- [ ] Migrations 001–006 aplicadas  
- [ ] Sign ups desabilitado  
- [ ] `VITE_FISCAL_PROXY_URL` apontando para `fiscal-proxy`  
- [ ] Secrets Focus/Nuvem no Edge (não no frontend)  
- [ ] CORS Supabase só do domínio  
- [ ] Teste homologação NFC-e  
- [ ] Master trocou senha inicial  
- [ ] Backup do projeto Supabase agendado  
