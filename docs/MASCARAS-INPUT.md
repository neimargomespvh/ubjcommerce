# Máscaras de input

`src/utils/masks.ts` · `src/components/ui/MaskedInput.tsx`

| Tipo | Formato |
|------|--------|
| cpf | 000.000.000-00 |
| cnpj | 00.000.000/0000-00 |
| cpfCnpj | automático |
| phone | (00) 00000-0000 |
| cep | 00000-000 |
| ncm | 0000.00.00 |
| uf | AA |
| ibge | 7 dígitos |
| currency | 1.234,56 |
| accessKey | blocos de 4 |

Na gravação use `unmask()` para CPF/CNPJ/CEP (só dígitos).
