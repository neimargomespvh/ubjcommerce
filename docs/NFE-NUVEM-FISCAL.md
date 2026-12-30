# NF-e modelo 55 — Nuvem Fiscal

## Diferença NFC-e x NF-e

| | NFC-e (65) | NF-e (55) |
|--|------------|-----------|
| Uso | Varejo / PDV | B2B / atacado |
| Destinatário | Opcional (CPF) | Obrigatório + endereço + IBGE |
| DANFE | Cupom | Retrato |
| Scope OAuth | `nfce` | `nfe` |

## Fluxo no UbjCommerce

1. Fiscal → provedor **Nuvem Fiscal**
2. OAuth Client ID/Secret com scopes `nfe nfce empresa`
3. Empresa + certificado A1 no painel Nuvem Fiscal
4. Preencha destinatário (CPF/CNPJ, endereço, **código IBGE**)
5. Informe código da venda (itens) → **Emitir NF-e**
6. Polling automático até autorizar/rejeitar

## API

- `POST /nfe` — emissão
- `GET /nfe/{id}` — consulta / polling
- `POST /nfe/{id}/cancelamento` — cancelamento

Código: `src/services/nfeNuvemFiscalService.ts`
