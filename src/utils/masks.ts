/**
 * Máscaras de input — formatação visual + valor só dígitos quando necessário.
 */

export function onlyDigits(value: string, max?: number): string {
  const d = (value || '').replace(/\D/g, '');
  return max != null ? d.slice(0, max) : d;
}

/** CPF: 000.000.000-00 */
export function maskCpf(value: string): string {
  const d = onlyDigits(value, 11);
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

/** CNPJ: 00.000.000/0000-00 */
export function maskCnpj(value: string): string {
  const d = onlyDigits(value, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

/** CPF ou CNPJ automático pelo tamanho */
export function maskCpfCnpj(value: string): string {
  const d = onlyDigits(value, 14);
  if (d.length <= 11) return maskCpf(d);
  return maskCnpj(d);
}

/** CEP: 00000-000 */
export function maskCep(value: string): string {
  const d = onlyDigits(value, 8);
  return d.replace(/^(\d{5})(\d)/, '$1-$2');
}

/** Telefone BR: (00) 0000-0000 ou (00) 00000-0000 */
export function maskPhone(value: string): string {
  const d = onlyDigits(value, 11);
  if (d.length <= 10) {
    return d
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }
  return d
    .replace(/^(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2');
}

/** IE genérica: só alfanumérico superior, máx 14 */
export function maskIe(value: string): string {
  return (value || '').replace(/[^0-9A-Za-z./-]/g, '').slice(0, 20).toUpperCase();
}

/** NCM: 0000.00.00 */
export function maskNcm(value: string): string {
  const d = onlyDigits(value, 8);
  return d
    .replace(/^(\d{4})(\d)/, '$1.$2')
    .replace(/^(\d{4})\.(\d{2})(\d)/, '$1.$2.$3');
}

/** Chave NFC-e/NF-e 44 dígitos em blocos de 4 */
export function maskAccessKey(value: string): string {
  const d = onlyDigits(value, 44);
  return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

/** Moeda BRL digitável: mantém string "1.234,56" a partir de dígitos (centavos) */
export function maskCurrency(value: string): string {
  let d = onlyDigits(value);
  if (!d) return '';
  // evita zeros à esquerda excessivos
  d = d.replace(/^0+(?=\d)/, '');
  const cents = d.padStart(3, '0');
  const intPart = cents.slice(0, -2) || '0';
  const decPart = cents.slice(-2);
  const withDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${withDots},${decPart}`;
}

/** Converte máscara de moeda → number */
export function parseCurrency(masked: string): number {
  if (!masked || !String(masked).trim()) return 0;
  const normalized = String(masked).replace(/\./g, '').replace(',', '.');
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

/** UF: 2 letras maiúsculas */
export function maskUf(value: string): string {
  return (value || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
}

/** IBGE município: só 7 dígitos */
export function maskIbge(value: string): string {
  return onlyDigits(value, 7);
}

/** Data AAAA-MM-DD a partir de dígitos (para input type text) */
export function maskDateIso(value: string): string {
  const d = onlyDigits(value, 8);
  return d
    .replace(/^(\d{4})(\d)/, '$1-$2')
    .replace(/^(\d{4})-(\d{2})(\d)/, '$1-$2-$3');
}

export type MaskType =
  | 'cpf'
  | 'cnpj'
  | 'cpfCnpj'
  | 'cep'
  | 'phone'
  | 'ie'
  | 'ncm'
  | 'accessKey'
  | 'currency'
  | 'uf'
  | 'ibge'
  | 'dateIso'
  | 'digits';

export function applyMask(type: MaskType, value: string, digitsMax?: number): string {
  switch (type) {
    case 'cpf':
      return maskCpf(value);
    case 'cnpj':
      return maskCnpj(value);
    case 'cpfCnpj':
      return maskCpfCnpj(value);
    case 'cep':
      return maskCep(value);
    case 'phone':
      return maskPhone(value);
    case 'ie':
      return maskIe(value);
    case 'ncm':
      return maskNcm(value);
    case 'accessKey':
      return maskAccessKey(value);
    case 'currency':
      return maskCurrency(value);
    case 'uf':
      return maskUf(value);
    case 'ibge':
      return maskIbge(value);
    case 'dateIso':
      return maskDateIso(value);
    case 'digits':
      return onlyDigits(value, digitsMax);
    default:
      return value;
  }
}

/** Valor “cru” para gravar (só dígitos quando faz sentido) */
export function unmask(type: MaskType, value: string): string {
  if (type === 'currency') return String(parseCurrency(value));
  if (type === 'ie' || type === 'uf') return applyMask(type, value);
  if (type === 'dateIso') return applyMask('dateIso', value);
  return onlyDigits(value);
}
