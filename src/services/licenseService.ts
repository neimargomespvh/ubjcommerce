/**
 * Controle de licença / contrato de uso por empresa.
 * - Aviso a partir de 3 dias antes do vencimento
 * - Bloqueio no dia do vencimento (e após), exceto liberação pelo Master (owner)
 */
import type { Company, UserProfile } from '../types/erp';
import { erpStorage } from './storage';
import { logAudit } from './auditLogger';

import { isSupabaseConfigured, getSupabaseConfigResolved } from './supabaseClient';

export type LicenseLevel = 'ok' | 'warning' | 'blocked';



export type ServerLicensePayload = {
  source: 'server';
  found: boolean;
  level: LicenseLevel;
  message: string;
  daysRemaining: number | null;
  endDate: string | null;
  status: string | null;
  enforce: boolean;
  planCode?: string;
  maxBranches?: number;
  maxTerminals?: number;
};

let lastServerLicense: ServerLicensePayload | null = null;
let lastServerFetchedAt = 0;

export function getCachedServerLicense(): ServerLicensePayload | null {
  return lastServerLicense;
}

/**
 * Consulta Edge Function license-check.
 * Se enforce=true e level=blocked, prevalece sobre o status local.
 */
export async function refreshLicenseFromServer(company?: Company | null): Promise<ServerLicensePayload | null> {
  if (!isSupabaseConfigured()) return null;
  const c = company || erpStorage.getCompanies()[0];
  if (!c) return null;

  const cfg = getSupabaseConfigResolved();
  const base = cfg.projectUrl.replace(/\/$/, '');
  const url = `${base}/functions/v1/license-check`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.publishableKey}`,
        apikey: cfg.publishableKey,
      },
      body: JSON.stringify({
        company_id: c.id,
        company_key: c.cnpj || c.id,
      }),
    });
    if (!res.ok) {
      console.warn('[license] server check HTTP', res.status);
      return null;
    }
    const data = (await res.json()) as ServerLicensePayload;
    lastServerLicense = data;
    lastServerFetchedAt = Date.now();
    // Espelha data de vencimento no storage local (UI)
    if (data.found && data.endDate && c.id) {
      const companies = erpStorage.getCompanies();
      const idx = companies.findIndex((x) => x.id === c.id);
      if (idx >= 0) {
        const status =
          data.level === 'blocked'
            ? data.status === 'suspended'
              ? 'suspended'
              : 'expired'
            : 'active';
        companies[idx] = {
          ...companies[idx],
          contractEndDate: data.endDate,
          contractStatus: status as Company['contractStatus'],
        };
        erpStorage.saveCompany(companies[idx]);
      }
    }
    return data;
  } catch (e) {
    console.warn('[license] server check failed', e);
    return null;
  }
}

export function getLicenseStatusMerged(company?: Company | null): LicenseStatus {
  const local = getLicenseStatus(company);
  const server = lastServerLicense;
  if (!server || !server.enforce || !server.found) return local;
  if (server.level === 'blocked') {
    return {
      ...local,
      level: 'blocked',
      daysRemaining: server.daysRemaining,
      endDate: server.endDate,
      message: server.message,
      requiresMasterUnlock: true,
    };
  }
  if (server.level === 'warning' && local.level === 'ok') {
    return {
      ...local,
      level: 'warning',
      daysRemaining: server.daysRemaining,
      endDate: server.endDate,
      message: server.message,
    };
  }
  return local;
}

export const LICENSE_WARN_DAYS = 3;


export interface LicenseStatus {
  level: LicenseLevel;
  company: Company;
  /** Dias restantes (negativo = já venceu). null = sem data cadastrada (tratado como ok com aviso) */
  daysRemaining: number | null;
  endDate: string | null;
  message: string;
  /** Se true, só Master/owner pode operar (renovar) */
  requiresMasterUnlock: boolean;
}

function parseDateOnly(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function todayOnly(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 0, 0, 0, 0);
}

/** Diferença em dias: end - today (0 = vence hoje) */
export function daysUntil(endDate: string): number {
  const end = parseDateOnly(endDate);
  const t = todayOnly();
  return Math.round((end.getTime() - t.getTime()) / (24 * 60 * 60 * 1000));
}

export function getLicenseStatus(company?: Company | null): LicenseStatus {
  const companies = erpStorage.getCompanies();
  const c = company || companies[0];
  if (!c) {
    return {
      level: 'blocked',
      company: {
        id: '',
        name: '—',
        tradeName: '',
        cnpj: '',
        stateRegistration: '',
        taxRegime: 'simples_nacional',
        address: { street: '', number: '', neighborhood: '', city: '', state: '', zipCode: '' },
        phone: '',
        email: '',
      },
      daysRemaining: null,
      endDate: null,
      message: 'Nenhuma empresa cadastrada.',
      requiresMasterUnlock: true,
    };
  }

  if (c.contractStatus === 'suspended') {
    return {
      level: 'blocked',
      company: c,
      daysRemaining: c.contractEndDate ? daysUntil(c.contractEndDate) : null,
      endDate: c.contractEndDate || null,
      message: 'Contrato suspenso pelo administrador. Solicite liberação ao Master.',
      requiresMasterUnlock: true,
    };
  }

  if (!c.contractEndDate) {
    return {
      level: 'ok',
      company: c,
      daysRemaining: null,
      endDate: null,
      message: 'Contrato sem data de vencimento definida.',
      requiresMasterUnlock: false,
    };
  }

  const days = daysUntil(c.contractEndDate);

  // No dia do vencimento (days === 0) e após (days < 0) → bloqueio
  if (days <= 0 || c.contractStatus === 'expired') {
    // Sincroniza status persistido
    if (c.contractStatus !== 'expired') {
      erpStorage.saveCompany({ ...c, contractStatus: 'expired' });
    }
    return {
      level: 'blocked',
      company: { ...c, contractStatus: 'expired' },
      daysRemaining: days,
      endDate: c.contractEndDate,
      message:
        days === 0
          ? `Contrato vence hoje (${formatBr(c.contractEndDate)}). Acesso bloqueado até renovação pelo Master.`
          : `Contrato vencido em ${formatBr(c.contractEndDate)} (há ${Math.abs(days)} dia(s)). Acesso bloqueado.`,
      requiresMasterUnlock: true,
    };
  }

  if (days <= LICENSE_WARN_DAYS) {
    return {
      level: 'warning',
      company: c,
      daysRemaining: days,
      endDate: c.contractEndDate,
      message: `Atenção: o contrato vence em ${days} dia(s) (${formatBr(c.contractEndDate)}). Providencie a renovação.`,
      requiresMasterUnlock: false,
    };
  }

  return {
    level: 'ok',
    company: c,
    daysRemaining: days,
    endDate: c.contractEndDate,
    message: `Contrato válido até ${formatBr(c.contractEndDate)} (${days} dias restantes).`,
    requiresMasterUnlock: false,
  };
}

export function formatBr(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** Master renova ou ajusta vencimento */
export function renewContract(
  companyId: string,
  newEndDate: string,
  actor: UserProfile,
  notes?: string
): Company {
  if (actor.role !== 'owner' && actor.role !== 'admin') {
    throw new Error('Apenas Master/Admin pode renovar o contrato.');
  }
  const c = erpStorage.getCompanyById(companyId);
  if (!c) throw new Error('Empresa não encontrada.');

  const updated: Company = {
    ...c,
    contractEndDate: newEndDate.slice(0, 10),
    contractStatus: 'active',
    contractNotes: notes ?? c.contractNotes,
    contractRenewedBy: actor.id,
    contractRenewedAt: new Date().toISOString(),
  };
  erpStorage.saveCompany(updated);
  logAudit({
    category: 'settings',
    action: 'contract.renewed',
    summary: `Contrato renovado até ${newEndDate} — ${c.name}`,
    severity: 'info',
    entityType: 'company',
    entityId: companyId,
    metadata: { companyId, newEndDate, by: actor.email },
    actor,
  });
  return updated;
}

export function suspendContract(companyId: string, actor: UserProfile, reason?: string): Company {
  if (actor.role !== 'owner') {
    throw new Error('Apenas o Master pode suspender o contrato.');
  }
  const c = erpStorage.getCompanyById(companyId);
  if (!c) throw new Error('Empresa não encontrada.');
  const updated: Company = {
    ...c,
    contractStatus: 'suspended',
    contractNotes: reason || c.contractNotes,
  };
  erpStorage.saveCompany(updated);
  logAudit({
    category: 'settings',
    action: 'contract.suspended',
    summary: `Contrato suspenso — ${c.name}`,
    severity: 'warning',
    entityType: 'company',
    entityId: companyId,
    metadata: { companyId, by: actor.email, reason },
    actor,
  });
  return updated;
}

// ---------------------------------------------------------------------------
// Ativação comercial por chave de produto (offline-capable)
// Formato: UBJ-1Y-YYYYMMDD-XXXXXXXX  (1Y = 1 ano a partir da data embutida ou end date)
// Checksum: 8 hex de SHA-256("ubj-lic-v1|{digitsCnpj}|{YYYYMMDD}|{plan}")
// ---------------------------------------------------------------------------

export type LicensePlanCode = '1M' | '3M' | '1Y' | '2Y' | 'LIFETIME';

const PLAN_DAYS: Record<LicensePlanCode, number | null> = {
  '1M': 30,
  '3M': 90,
  '1Y': 365,
  '2Y': 730,
  LIFETIME: null,
};

const LIC_PEPPER = 'ubj-lic-v1';

async function sha256Hex(msg: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // fallback simples (não criptográfico) para ambientes sem subtle
  let h = 0;
  for (let i = 0; i < msg.length; i++) h = (Math.imul(31, h) + msg.charCodeAt(i)) | 0;
  return Math.abs(h).toString(16).padStart(8, '0').repeat(4).slice(0, 64);
}

function digitsOnly(s: string): string {
  return (s || '').replace(/\D/g, '');
}

function addDaysIso(fromIso: string, days: number): string {
  const d = new Date(fromIso.slice(0, 10) + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Gera chave de produto (uso interno / revenda). */
export async function generateProductKey(
  cnpj: string,
  plan: LicensePlanCode = '1Y',
  anchorDate?: string
): Promise<string> {
  const dig = digitsOnly(cnpj);
  if (dig.length !== 14) throw new Error('CNPJ deve ter 14 dígitos para gerar chave.');
  const anchor = (anchorDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  if (!/^\d{8}$/.test(anchor)) throw new Error('Data âncora inválida.');
  const hash = await sha256Hex(`${LIC_PEPPER}|${dig}|${anchor}|${plan}`);
  const check = hash.slice(0, 8).toUpperCase();
  return `UBJ-${plan}-${anchor}-${check}`;
}

export type ProductKeyParse =
  | { ok: true; plan: LicensePlanCode; anchor: string; endDate: string }
  | { ok: false; error: string };

export async function parseProductKey(key: string, cnpj: string): Promise<ProductKeyParse> {
  const raw = (key || '').trim().toUpperCase().replace(/\s+/g, '');
  const m = raw.match(/^UBJ-(1M|3M|1Y|2Y|LIFETIME)-(\d{8})-([A-F0-9]{8})$/);
  if (!m) {
    return {
      ok: false,
      error: 'Formato inválido. Use UBJ-1Y-AAAAMMDD-XXXXXXXX (chave fornecida na compra).',
    };
  }
  const plan = m[1] as LicensePlanCode;
  const anchor = m[2];
  const check = m[3];
  const dig = digitsOnly(cnpj);
  if (dig.length !== 14) {
    return { ok: false, error: 'CNPJ da empresa incompleto — configure a empresa antes de ativar.' };
  }
  const expect = (await sha256Hex(`${LIC_PEPPER}|${dig}|${anchor}|${plan}`)).slice(0, 8).toUpperCase();
  if (expect !== check) {
    return { ok: false, error: 'Chave não confere com o CNPJ desta instalação.' };
  }
  const anchorIso = `${anchor.slice(0, 4)}-${anchor.slice(4, 6)}-${anchor.slice(6, 8)}`;
  const days = PLAN_DAYS[plan];
  const endDate =
    days == null
      ? '2099-12-31'
      : addDaysIso(anchorIso, days);
  return { ok: true, plan, anchor: anchorIso, endDate };
}

/** Ativa licença a partir da chave de produto. */
export async function activateProductKey(
  key: string,
  companyId: string,
  actor: UserProfile
): Promise<{ company: Company; endDate: string; plan: LicensePlanCode }> {
  if (actor.role !== 'owner' && actor.role !== 'admin') {
    throw new Error('Apenas Master/Admin pode ativar chave de produto.');
  }
  const c = erpStorage.getCompanyById(companyId);
  if (!c) throw new Error('Empresa não encontrada.');
  const parsed = await parseProductKey(key, c.cnpj);
  if (!parsed.ok) throw new Error(parsed.error);

  const updated: Company = {
    ...c,
    contractEndDate: parsed.endDate,
    contractStatus: 'active',
    contractNotes: `Ativado com chave ${key.trim().toUpperCase().slice(0, 24)}… plano ${parsed.plan}`,
    contractRenewedBy: actor.id,
    contractRenewedAt: new Date().toISOString(),
    productKeyLast4: key.replace(/\s/g, '').slice(-4).toUpperCase(),
  };
  erpStorage.saveCompany(updated);
  logAudit({
    category: 'settings',
    action: 'contract.product_key_activated',
    summary: `Licença ativada até ${parsed.endDate} (plano ${parsed.plan}) — ${c.name}`,
    severity: 'info',
    entityType: 'company',
    entityId: companyId,
    metadata: { plan: parsed.plan, endDate: parsed.endDate, by: actor.email },
    actor,
  });
  return { company: updated, endDate: parsed.endDate, plan: parsed.plan };
}
