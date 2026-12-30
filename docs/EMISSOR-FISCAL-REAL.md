# Emissor fiscal real — UbjCommerce

## Gateways suportados

| Provider | Auth | Painel |
|----------|------|--------|
| **focusnfe** | HTTP Basic (token) | https://focusnfe.com.br |
| **nuvemfiscal** | OAuth2 client_credentials | https://nuvemfiscal.com.br |
| simulated | — | SEM VALOR FISCAL |

## Passo a passo (Focus NFe)

1. Cadastre a empresa e o **certificado A1** no painel Focus
2. Habilite NFC-e e informe o **CSC** da SEFAZ da UF
3. Copie o token da API
4. No UbjCommerce → Fiscal → provedor Focus NFe → cole o token
5. Ambiente Homologação → Testar API → venda de teste no PDV
6. Só então mude para Produção

## Passo a passo (Nuvem Fiscal)

1. Cadastre empresa + certificado A1
2. Crie credencial OAuth com scope `nfce`
3. Informe Client ID e Secret no Fiscal (ou Bearer)
4. Homologação (sandbox) antes de produção

## O que o PDV grava

- `fiscalStatus: emitida` só se o gateway autorizar
- `fiscalKey` (44 dígitos), `fiscalProtocol`, `fiscalQrcodeUrl`
- Contingência: fila local + retransmissão

## CORS

Dev: proxies Vite `/api/focusnfe/*` e `/api/nuvemfiscal/*`.
Produção: `VITE_FISCAL_PROXY_URL` apontando para backend/Edge.

## Importante

Sem gateway configurado, o cupom exibe **SEM VALOR FISCAL**.

## Produção (obrigatório a partir de 1.8.0)

- Defina `VITE_FISCAL_PROXY_URL` apontando para backend/Edge que injeta o token.
- Variáveis `VITE_FOCUSNFE_TOKEN` / `VITE_NUVEMFISCAL_CLIENT_SECRET` são **ignoradas no build de produção**.
- Sem proxy e sem token configurado na aba Fiscal, o cupom permanece **SEM VALOR FISCAL**.
