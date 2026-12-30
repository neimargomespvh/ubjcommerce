# Contingência offline NFC-e

## Quando entra em contingência

1. Operador marca **Contingência offline** no módulo Fiscal (justificativa ≥ 15 caracteres)
2. Navegador reporta `navigator.onLine === false`
3. Toggle online do ERP está desligado
4. Falha de rede/CORS/API Focus no momento da emissão

## O que é gravado

- Documento local em `erp_fiscal_docs` com `status: contingencia_offline`
- `pendingTransmission: true`
- Chave/número locais (provisórios até a autorização SEFAZ)
- Referência ligada à venda (`saleId`)

## Retransmissão

Com internet + token Focus NFe:

- **Fiscal → Fila de contingência → Retransmitir todas**
- Ou **Enviar** em cada item

O sistema gera nova `ref` (`…-r{timestamp}`) para não colidir com a tentativa offline e chama `POST /nfce` na Focus → SEFAZ.

## Boas práticas

- Ative contingência só com justificativa real (queda SEFAZ/link)
- Retransmita assim que possível (prazos variam por UF)
- Mantenha o certificado e CSC válidos no painel Focus
- Homologue em ambiente de homologação antes de produção

## Instalador Windows

`INSTALAR.bat` prepara Node, npm, atalhos e scripts. Ver `LEIA-ME-INSTALACAO.txt`.
