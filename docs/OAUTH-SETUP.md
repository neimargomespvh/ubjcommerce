# Configurar OAuth — UbjCommerce

O login social usa Supabase Auth (signInWithOAuth + PKCE).

## 1. Projeto Supabase

1. Crie/abra o projeto em https://supabase.com
2. Settings → API: copie Project URL e anon public key
3. No app, arquivo `.env.local`:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
VITE_OAUTH_PROVIDERS=google,github
```

4. Reinicie `npm run dev`

## 2. URL de redirecionamento

Authentication → URL Configuration

- Site URL: `http://localhost:3000` (dev) ou domínio de produção
- Redirect URLs: `http://localhost:3000/**` e `https://seu-dominio.com/**`

## 3. Ativar provedores

Authentication → Providers

### Google
1. Google Cloud Console → Credentials → OAuth client ID (Web)
2. Authorized redirect URI: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
3. Cole Client ID e Secret no Supabase → Google → Enable

### GitHub
1. GitHub → Settings → Developer settings → OAuth Apps
2. Callback URL: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
3. Cole no Supabase → GitHub → Enable

### Microsoft (Azure)
1. Azure Portal → App registrations
2. Redirect: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
3. Ative no Supabase → Azure

### Apple
1. Apple Developer → Services ID + return URL do callback Supabase
2. Ative no Supabase → Apple

## 4. Perfis e Master

No primeiro login OAuth o app cria `profiles` (rode as migrations SQL).
Master local offline: admin@ubjcommerce.com / [REDACTED — troque no primeiro login]
Promova usuários OAuth em Usuários & Permissões ou SQL em profiles.role.

## 5. Produção

HTTPS nas URLs, RLS ativo, nunca use service_role no frontend.
