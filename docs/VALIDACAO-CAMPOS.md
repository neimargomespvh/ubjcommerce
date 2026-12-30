# Validação de campos obrigatórios

Módulo: `src/utils/validation.ts`

## Funções

- `validate(rules, data)` → `{ ok, errors, message }`
- `isValidCpf` / `isValidCnpj` / `isValidCpfCnpj`
- `isValidEmail` / `isValidCep` / `isValidUf` / `isValidIbge`

## Regras por domínio

| Domínio | Campos principais |
|---------|-------------------|
| Produto | nome*, SKU*, preço ≥ 0, NCM 8 dígitos |
| Cliente | nome*, CPF/CNPJ*, e-mail, CEP, UF |
| Fornecedor | razão*, CNPJ*, e-mail, UF |
| Empresa | razão*, CNPJ*, data contrato |
| Usuário | nome*, e-mail*, senha ≥ 8 |
| NF-e dest. | doc*, nome*, endereço*, CEP*, UF*, IBGE* |
| Gateway fiscal | token/OAuth, série, contingência ≥ 15 chars |

## Telas integradas

- Produtos, Clientes/Fornecedores, Empresas/Contrato
- Usuários & Permissões, Fiscal (config + emissão NF-e)
- Serviço `nfeNuvemFiscalService` (servidor de regras no emit)
