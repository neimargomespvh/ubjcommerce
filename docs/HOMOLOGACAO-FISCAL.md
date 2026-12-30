# Homologação fiscal NFC-e — checklist (Semana 3)

Objetivo: validar emissão **com valor fiscal** em ambiente de **homologação** SEFAZ antes de produção.

## Pré-requisitos

1. CNPJ e IE da empresa em situação regular na UF  
2. Certificado **A1** cadastrado no gateway (Focus NFe ou Nuvem Fiscal)  
3. CSC e idToken da SEFAZ (NFC-e) obtidos no portal da SEFAZ da UF  
4. Edge Function `fiscal-proxy` deployada com secrets  
5. App em HTTPS (ou localhost + proxy Vite)  
6. `VITE_FISCAL_PROXY_URL=https://<ref>.supabase.co/functions/v1/fiscal-proxy`  
7. Provider = `focusnfe` ou `nuvemfiscal`, ambiente = **homologacao**

## UF sugerida para primeiro ciclo

Comece pela UF do emitente (ex.: **RO**). Cada UF tem portal e regras de contingência próprias; o gateway abstrai o XML, mas o cadastro CSC/série é por empresa/UF.

## Roteiro de testes

| # | Caso | Resultado esperado |
|---|------|--------------------|
| 1 | Testar API na aba Fiscal | HTTP 200 / empresas ou status OK |
| 2 | Venda PDV 1 item, CPF omitido | NFC-e autorizada em homologação; chave 44 dígitos |
| 3 | Venda com CPF válido | Autorizada; destinatário preenchido |
| 4 | Produto com NCM/CFOP/CSOSN | Sem rejeição de tributação básica |
| 5 | Impressão / QR code | QR acessível; cupom não exibe "SEM VALOR FISCAL" |
| 6 | Contingência offline | Fila local; retransmissão ao voltar online |
| 7 | Numeração | `nextNumber` incrementa; sem duplicar nNF |
| 8 | Cancelamento (se suportado pelo gateway) | Status cancelado no painel Focus/Nuvem |

## Evidências a guardar

- Print da autorização (protocolo + chave)  
- XML ou JSON de retorno do gateway  
- Número da série e nNF usados  
- Versão do app (`1.8.2+`) e data/hora  

## Critério de “pronto para produção”

- [ ] Pelo menos **3** NFC-e autorizadas em homologação  
- [ ] Nenhuma rejeição aberta sem causa conhecida  
- [ ] Proxy sem token no bundle (`VITE_*` secret vazio em prod build)  
- [ ] Backup local testado (export/import)  
- [ ] Plano de contingência documentado para a loja  

## Produção

Só após o checklist acima: alterar ambiente para **producao** no painel Fiscal, CSC de produção, e repetir **uma** venda controlada de baixo valor.

## Referências

- `docs/EMISSOR-FISCAL-REAL.md`  
- `docs/DEPLOY-PRODUCAO.md`  
- Portais SEFAZ da UF do emitente  
