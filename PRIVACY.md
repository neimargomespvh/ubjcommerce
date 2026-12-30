# Política de Privacidade e LGPD — UbjCommerce

**Versão:** 1.8.0  
**Última atualização:** 2026-12-29

## 1. Controlador

O **cliente contratante** (empresa que adquire/licencia o UbjCommerce) é, em regra, o **controlador** dos dados pessoais de clientes, fornecedores e operadores processados no sistema.

O autor/fornecedor do software processa dados apenas quando atua como **operador** (ex.: hospedagem SaaS contratada, suporte técnico com acesso autorizado).

## 2. Dados tratados

| Categoria | Exemplos | Base legal típica |
|-----------|----------|-------------------|
| Cadastro comercial | nome, CPF/CNPJ, endereço, telefone, e-mail | execução de contrato / legítimo interesse |
| Operadores | e-mail, papel/perfil, logs de auditoria | legítimo interesse / obrigação legal |
| Fiscal | dados de NFC-e, chave de acesso | obrigação legal |
| Técnicos | IP, device, fila de sincronização | legítimo interesse (segurança e operação) |

Senhas locais são armazenadas com **hash** (quando possível). Credenciais de gateways fiscais não devem ser embutidas no frontend em produção.

## 3. Finalidades

- Operação de PDV, estoque, vendas, compras e financeiro  
- Emissão e contingência de documentos fiscais  
- Auditoria de ações de operadores  
- Sincronização offline → nuvem (Supabase), quando configurada  

## 4. Compartilhamento

Dados podem ser enviados a:

- **Supabase** (backend escolhido pelo cliente), se configurado  
- **Gateways fiscais** (Focus NFe, Nuvem Fiscal, etc.) para autorização SEFAZ  
- Autoridades fiscais, quando exigido por lei  

## 5. Armazenamento e retenção

- **Offline:** IndexedDB no navegador/dispositivo  
- **Online:** banco do projeto Supabase do cliente  
- Logs de auditoria locais: retenção limitada (ex.: últimos eventos configurados)  
- Documentos fiscais: retenção conforme legislação aplicável  

## 6. Direitos do titular (LGPD)

O titular pode solicitar ao **controlador** (empresa cliente): acesso, correção, anonimização, portabilidade, eliminação e informação sobre compartilhamentos, nos termos da Lei 13.709/2018.

## 7. Segurança

- Row Level Security (RLS) no Supabase quando migrations forem aplicadas  
- Cadastro público desabilitado no aplicativo  
- Recomendação: HTTPS, proxy fiscal em produção, troca obrigatória da senha inicial do Master  

## 8. Contato

Titulares devem contatar o **encarregado (DPO) ou responsável** da empresa que utiliza o UbjCommerce.  
Questões sobre o produto: conforme contrato comercial com o fornecedor.

Este documento é um modelo operacional e deve ser adaptado ao contexto jurídico de cada implantação.
