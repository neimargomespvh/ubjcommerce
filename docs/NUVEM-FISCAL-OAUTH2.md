# Nuvem Fiscal — OAuth 2.0 no UbjCommerce

## Fluxo

```
Client ID + Client Secret
        │
        ▼
POST https://auth.nuvemfiscal.com.br/oauth/token
  grant_type=client_credentials
  scope=nfce empresa
        │
        ▼
access_token (Bearer)  ── cache sessionStorage (~1h)
        │
        ▼
POST /nfce  (API sandbox ou produção)
        │
        ▼
GET /nfce/{id}  (polling se status pendente)
        │
        ▼
chave + protocolo SEFAZ
```

## Configuração no sistema

1. Fiscal → Provedor **Nuvem Fiscal → SEFAZ**
2. Ambiente: Homologação (sandbox) ou Produção
3. Cole **Client ID** e **Client Secret**
4. **Testar OAuth / API**
5. PDV com emissão automática

## Variáveis de ambiente

```env
VITE_FISCAL_PROVIDER=nuvemfiscal
VITE_NUVEMFISCAL_CLIENT_ID=
VITE_NUVEMFISCAL_CLIENT_SECRET=
# opcional se já tiver bearer:
VITE_NUVEMFISCAL_TOKEN=
```

## Pré-requisitos na conta Nuvem Fiscal

- Empresa (CNPJ) cadastrada
- Certificado A1 vinculado
- CSC / config NFC-e da UF
- Credencial OAuth com scope `nfce` (e `empresa` para testes)

## Arquivos

- `src/services/nuvemFiscalOAuth.ts` — token, cache, retry 401
- `src/services/sefazNfceService.ts` — payload, emissão, polling

## CORS

Localhost: proxy Vite `/api/nuvemfiscal/auth` e `/api/nuvemfiscal/sandbox|prod`.
Produção: backend/Edge ou `VITE_FISCAL_PROXY_URL`.
