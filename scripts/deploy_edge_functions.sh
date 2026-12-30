#!/usr/bin/env bash
# Deploy das Edge Functions Supabase (fiscal-proxy + license-check)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v supabase >/dev/null 2>&1; then
  echo "Instale a CLI: npm i -g supabase  OU  https://supabase.com/docs/guides/cli"
  exit 1
fi

echo "→ Login / link (se necessário): supabase login && supabase link --project-ref SEU_REF"
echo "→ Deploy fiscal-proxy..."
supabase functions deploy fiscal-proxy --no-verify-jwt
echo "→ Deploy license-check..."
supabase functions deploy license-check --no-verify-jwt

echo ""
echo "Secrets sugeridos (dashboard ou CLI):"
echo "  supabase secrets set FOCUSNFE_TOKEN=... NUVEM_CLIENT_ID=... NUVEM_CLIENT_SECRET=..."
echo ""
echo "URLs:"
echo "  https://<PROJECT>.supabase.co/functions/v1/fiscal-proxy"
echo "  https://<PROJECT>.supabase.co/functions/v1/license-check"
echo ""
echo "No .env.local do front:"
echo "  VITE_FISCAL_PROXY_URL=https://<PROJECT>.supabase.co/functions/v1/fiscal-proxy"
