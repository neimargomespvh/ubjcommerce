/**
 * Validação de campos obrigatórios e formatos (CPF/CNPJ, e-mail, CEP, etc.)
 * Uso: const r = validate(rules, data); if (!r.ok) show r.errors
 */

export type FieldErrors = Record<string, string>;

export interface ValidationResult {
  ok: boolean;
  errors: FieldErrors;
  /** Primeira mensagem (toast / banner) */
  message?: string;
}

export type Rule =
  | { field: string; label?: string; required?: boolean }
  | { field: string; label?: string; minLength: number }
  | { field: string; label?: string; maxLength: number }
  | { field: string; label?: string; min: number }
  | { field: string; label?: string; max: number }
  | { field: string; label?: string; email: true }
  | { field: string; label?: string; cpf: true }
  | { field: string; label?: string; cnpj: true }
  | { field: string; label?: string; cpfCnpj: true }
  | { field: string; label?: string; cep: true }
  | { field: string; label?: string; uf: true }
  | { field: string; label?: string; ibge: true }
  | { field: string; label?: string; positive?: boolean; nonNegative?: boolean }
  | { field: string; label?: string; match: string; matchLabel?: string }
  | { field: string; label?: string; custom: (value: unknown, data: Record<string, unknown>) => string | null };

export function onlyDigits(s: unknown): string {
  return String(s ?? '').replace(/\D/g, '');
}

export function isBlank(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (typeof v === 'number') return Number.isNaN(v);
  return false;
}

/** Valida CPF (11 dígitos + dígitos verificadores) */
export function isValidCpf(raw: string): boolean {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1+$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i], 10) * (10 - i);
  let d1 = (sum * 10) % 11;
  if (d1 === 10) d1 = 0;
  if (d1 !== parseInt(cpf[9], 10)) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i], 10) * (11 - i);
  let d2 = (sum * 10) % 11;
  if (d2 === 10) d2 = 0;
  return d2 === parseInt(cpf[10], 10);
}

/** Valida CNPJ (14 dígitos + dígitos verificadores) */
export function isValidCnpj(raw: string): boolean {
  const cnpj = onlyDigits(raw);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1+$/.test(cnpj)) return false;
  const calc = (base: string, factors: number[]) => {
    let sum = 0;
    for (let i = 0; i < factors.length; i++) sum += parseInt(base[i], 10) * factors[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === parseInt(cnpj[12], 10) && d2 === parseInt(cnpj[13], 10);
}

export function isValidCpfCnpj(raw: string): boolean {
  const d = onlyDigits(raw);
  if (d.length === 11) return isValidCpf(d);
  if (d.length === 14) return isValidCnpj(d);
  return false;
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim());
}

export function isValidCep(raw: string): boolean {
  return onlyDigits(raw).length === 8;
}

export function isValidUf(raw: string): boolean {
  return /^[A-Za-z]{2}$/.test(String(raw || '').trim());
}

/** Código município IBGE: 7 dígitos */
export function isValidIbge(raw: string): boolean {
  return onlyDigits(raw).length === 7;
}

export function validate(
  rules: Rule[],
  data: Record<string, unknown>
): ValidationResult {
  const errors: FieldErrors = {};

  for (const rule of rules) {
    const field = rule.field;
    if (errors[field]) continue;
    const label = ('label' in rule && rule.label) || field;
    const value = data[field];

    if ('required' in rule && rule.required && isBlank(value)) {
      errors[field] = `${label} é obrigatório.`;
      continue;
    }
    if (isBlank(value) && !('required' in rule && rule.required)) {
      // campos opcionais vazios: pula demais regras
      if (!('match' in rule)) continue;
    }

    if ('minLength' in rule && String(value ?? '').trim().length < rule.minLength) {
      errors[field] = `${label} deve ter no mínimo ${rule.minLength} caracteres.`;
      continue;
    }
    if ('maxLength' in rule && String(value ?? '').length > rule.maxLength) {
      errors[field] = `${label} deve ter no máximo ${rule.maxLength} caracteres.`;
      continue;
    }
    if ('min' in rule && Number(value) < rule.min) {
      errors[field] = `${label} deve ser ≥ ${rule.min}.`;
      continue;
    }
    if ('max' in rule && Number(value) > rule.max) {
      errors[field] = `${label} deve ser ≤ ${rule.max}.`;
      continue;
    }
    if ('positive' in rule && rule.positive && !(Number(value) > 0)) {
      errors[field] = `${label} deve ser maior que zero.`;
      continue;
    }
    if ('nonNegative' in rule && rule.nonNegative && Number(value) < 0) {
      errors[field] = `${label} não pode ser negativo.`;
      continue;
    }
    if ('email' in rule && rule.email && !isValidEmail(String(value))) {
      errors[field] = `${label} inválido.`;
      continue;
    }
    if ('cpf' in rule && rule.cpf && !isValidCpf(String(value))) {
      errors[field] = `${label}: CPF inválido.`;
      continue;
    }
    if ('cnpj' in rule && rule.cnpj && !isValidCnpj(String(value))) {
      errors[field] = `${label}: CNPJ inválido.`;
      continue;
    }
    if ('cpfCnpj' in rule && rule.cpfCnpj && !isValidCpfCnpj(String(value))) {
      errors[field] = `${label}: CPF ou CNPJ inválido.`;
      continue;
    }
    if ('cep' in rule && rule.cep && !isValidCep(String(value))) {
      errors[field] = `${label}: CEP inválido (8 dígitos).`;
      continue;
    }
    if ('uf' in rule && rule.uf && !isValidUf(String(value))) {
      errors[field] = `${label}: UF inválida (2 letras).`;
      continue;
    }
    if ('ibge' in rule && rule.ibge && !isValidIbge(String(value))) {
      errors[field] = `${label}: código IBGE deve ter 7 dígitos.`;
      continue;
    }
    if ('match' in rule) {
      if (String(value) !== String(data[rule.match] ?? '')) {
        errors[field] = `${label} não confere com ${rule.matchLabel || rule.match}.`;
        continue;
      }
    }
    if ('custom' in rule) {
      const msg = rule.custom(value, data);
      if (msg) {
        errors[field] = msg;
        continue;
      }
    }
  }

  const keys = Object.keys(errors);
  return {
    ok: keys.length === 0,
    errors,
    message: keys.length ? errors[keys[0]] : undefined,
  };
}

/** Regras prontas por domínio */
export const ProductRules: Rule[] = [
  { field: 'name', label: 'Nome', required: true, minLength: 2 },
  { field: 'sku', label: 'SKU', required: true, minLength: 1 },
  { field: 'salePrice', label: 'Preço de venda', required: true, nonNegative: true },
  { field: 'costPrice', label: 'Custo', nonNegative: true },
  { field: 'ncm', label: 'NCM', custom: (v) => {
      if (isBlank(v)) return null;
      const d = onlyDigits(v);
      return d.length === 8 ? null : 'NCM deve ter 8 dígitos.';
    } },
];

export const CustomerRules: Rule[] = [
  { field: 'name', label: 'Nome', required: true, minLength: 2 },
  { field: 'cpfCnpj', label: 'CPF/CNPJ', required: true, cpfCnpj: true },
  { field: 'email', label: 'E-mail', email: true },
  { field: 'zipCode', label: 'CEP', cep: true },
  { field: 'state', label: 'UF', uf: true },
];

export const SupplierRules: Rule[] = [
  { field: 'name', label: 'Razão social', required: true, minLength: 2 },
  { field: 'cnpj', label: 'CNPJ', required: true, cnpj: true },
  { field: 'email', label: 'E-mail', email: true },
  { field: 'state', label: 'UF', uf: true },
];

export const CompanyRules: Rule[] = [
  { field: 'name', label: 'Razão social', required: true, minLength: 2 },
  { field: 'cnpj', label: 'CNPJ', required: true, cnpj: true },
  { field: 'contractEndDate', label: 'Vencimento do contrato', custom: (v) => {
      if (isBlank(v)) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return 'Data inválida (AAAA-MM-DD).';
      return null;
    } },
];

export const UserRules: Rule[] = [
  { field: 'name', label: 'Nome', required: true, minLength: 2 },
  { field: 'email', label: 'E-mail', required: true, email: true },
  { field: 'pin', label: 'Senha/PIN', minLength: 8 },
];

export const NfeDestRules: Rule[] = [
  { field: 'cpfCnpj', label: 'CPF/CNPJ do destinatário', required: true, cpfCnpj: true },
  { field: 'nome', label: 'Nome do destinatário', required: true, minLength: 2 },
  { field: 'logradouro', label: 'Logradouro', required: true, minLength: 2 },
  { field: 'numero', label: 'Número', required: true },
  { field: 'bairro', label: 'Bairro', required: true },
  { field: 'cep', label: 'CEP', required: true, cep: true },
  { field: 'uf', label: 'UF', required: true, uf: true },
  { field: 'municipio', label: 'Município', required: true, minLength: 2 },
  { field: 'codigoMunicipio', label: 'Código IBGE', required: true, ibge: true },
];

export const FiscalGatewayRules: Rule[] = [
  {
    field: 'provider',
    label: 'Provedor',
    custom: (v, data) => {
      if (v === 'focusnfe' && isBlank(data.apiToken)) return 'Token Focus NFe é obrigatório.';
      if (v === 'nuvemfiscal') {
        const hasOAuth = !isBlank(data.clientId) && !isBlank(data.clientSecret);
        const hasBearer = !isBlank(data.apiToken);
        if (!hasOAuth && !hasBearer) {
          return 'Nuvem Fiscal: informe Client ID e Secret (OAuth2) ou Bearer.';
        }
      }
      return null;
    },
  },
  { field: 'series', label: 'Série', min: 1 },
  { field: 'nextNumber', label: 'Próximo número', min: 1 },
  {
    field: 'contingencyJustification',
    label: 'Justificativa de contingência',
    custom: (v, data) => {
      if (data.contingencyActive && String(v || '').trim().length < 15) {
        return 'Justificativa de contingência: mínimo 15 caracteres.';
      }
      return null;
    },
  },
];

/** Classe CSS de input com erro */
export function inputErrorClass(errors: FieldErrors, field: string, base = ''): string {
  return errors[field]
    ? `${base} border-rose-400 ring-1 ring-rose-300`.trim()
    : base;
}
