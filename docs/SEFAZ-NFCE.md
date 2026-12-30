# NFC-e / SEFAZ — UbjCommerce

## Arquitetura

```
PDV (venda) → sefazNfceService.emitNfceForSale()
                → Focus NFe API v2 (JSON)
                    → assinatura + webservice SEFAZ (UF)
                        → autorizado | rejeitado
```

O frontend **não** usa certificado digital. Quem assina e fala com a SEFAZ é o gateway.

## Configuração rápida

1. Crie conta em https://focusnfe.com.br  
2. Cadastre a empresa + certificado A1  
3. Habilite NFC-e (modelo 65) e CSC da SEFAZ do estado  
4. Copie o **token** da API  
5. No UbjCommerce → **Fiscal**:
   - Provedor: Focus NFe  
   - Cole o token  
   - Ambiente: Homologação (testes) ou Produção  
   - Marque “Emitir NFC-e automaticamente ao finalizar venda”  
6. **Testar API**  
7. Faça uma venda no PDV  

Alternativa: `VITE_FOCUSNFE_TOKEN=...` no `.env.local` e reinicie o Vite.

## Endpoints usados

| Ação | Método |
|------|--------|
| Emitir | `POST /v2/nfce?ref={ref}` |
| Consultar | `GET /v2/nfce/{ref}` |
| Cancelar | `DELETE /v2/nfce/{ref}` |

Homologação: `https://homologacao.focusnfe.com.br`  
Produção: `https://api.focusnfe.com.br`  

Auth: HTTP Basic (token, senha vazia).

## Dev (CORS)

`vite.config.ts` proxy:

- `/api/focusnfe/homo` → homologação  
- `/api/focusnfe/prod` → produção  

## Contingência

Com “Contingência offline” ativo, a venda grava NFC-e local sem chamar a SEFAZ. Depois retransmita pelo painel Focus ou rotina de reenvio.

## Documentação oficial

https://doc.focusnfe.com.br/docs/nfce-operacoes-disponiveis-na-api
