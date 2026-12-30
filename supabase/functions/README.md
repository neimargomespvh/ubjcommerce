# Edge Functions — UbjCommerce

| Function | Uso |
|----------|-----|
| `fiscal-proxy` | Proxy de NFC-e (Focus / Nuvem Fiscal) — esconde tokens |
| `license-check` | Status de licença server-side (`company_licenses`) |

Deploy:

```bash
../scripts/deploy_edge_functions.sh
# ou
supabase functions deploy fiscal-proxy --no-verify-jwt
supabase functions deploy license-check --no-verify-jwt
```

JWT: em muitos setups o front chama com `anon` key no header `Authorization: Bearer`.  
Ajuste `--no-verify-jwt` conforme a política do projeto.
