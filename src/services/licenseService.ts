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
