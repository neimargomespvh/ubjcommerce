import type {
  AuditCategory,
  AuditLogEntry,
  AuditSeverity,
  UserProfile,
} from '../types/erp';
import { erpStorage } from './storage';

export interface AuditLogInput {
  category: AuditCategory;
  action: string;
  summary: string;
  severity?: AuditSeverity;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  source?: string;
  /** Se omitido, usa usuário/filial atuais do storage */
  actor?: UserProfile | null;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `aud_${crypto.randomUUID()}`;
  }
  return `aud_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Registra evento de auditoria de forma síncrona (cache + IndexedDB write-through).
 * Seguro para chamar de qualquer ponto da UI/services.
 */
export function logAudit(input: AuditLogInput): AuditLogEntry {
  const actor = input.actor === undefined ? erpStorage.getCurrentUser() : input.actor;
  const branch = erpStorage.getCurrentBranch();

  const entry: AuditLogEntry = {
    id: newId(),
    createdAt: new Date().toISOString(),
    category: input.category,
    action: input.action,
    severity: input.severity || 'info',
    summary: input.summary,
    userId: actor?.id,
    userName: actor?.name,
    userEmail: actor?.email,
    branchId: branch?.id,
    branchName: branch?.name,
    companyId: actor?.companyId || branch?.companyId,
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: input.metadata,
    source: input.source || 'ui',
  };

  try {
    erpStorage.appendAuditLog(entry);
  } catch (e) {
    console.warn('[audit] falha ao gravar log', e);
  }
  return entry;
}

/** Atalhos semânticos */
export const audit = {
  loginSuccess: (email: string, mode: string) =>
    logAudit({
      category: 'auth',
      action: 'login.success',
      summary: `Login bem-sucedido (${mode}): ${email}`,
      severity: 'info',
      metadata: { email, mode },
      source: 'auth',
    }),

  loginFailed: (email: string, reason: string) =>
    logAudit({
      category: 'auth',
      action: 'login.failed',
      summary: `Falha de login: ${email} — ${reason}`,
      severity: 'warning',
      metadata: { email, reason },
      source: 'auth',
      actor: null,
    }),

  logout: (user?: UserProfile | null) =>
    logAudit({
      category: 'auth',
      action: 'logout',
      summary: `Logout: ${user?.email || 'sessão'}`,
      actor: user,
      source: 'auth',
    }),

  userCreated: (target: UserProfile) =>
    logAudit({
      category: 'user',
      action: 'user.create',
      summary: `Usuário criado: ${target.name} (${target.email}) como ${target.role}`,
      severity: 'info',
      entityType: 'user',
      entityId: target.id,
      metadata: { role: target.role, branchId: target.branchId },
    }),

  userUpdated: (target: UserProfile, changes?: Record<string, unknown>) =>
    logAudit({
      category: 'user',
      action: 'user.update',
      summary: `Usuário atualizado: ${target.name} (${target.email})`,
      entityType: 'user',
      entityId: target.id,
      metadata: changes,
    }),

  userDeactivated: (target: UserProfile) =>
    logAudit({
      category: 'user',
      action: 'user.deactivate',
      summary: `Usuário desativado: ${target.name}`,
      severity: 'warning',
      entityType: 'user',
      entityId: target.id,
    }),

  permissionsChanged: (role: string) =>
    logAudit({
      category: 'permission',
      action: 'permissions.update',
      summary: `Matriz de permissões alterada para a função: ${role}`,
      severity: 'critical',
      metadata: { role },
    }),

  saleCreated: (saleId: string, total: number, isOffline: boolean) =>
    logAudit({
      category: 'sale',
      action: 'sale.create',
      summary: `Venda ${saleId} — R$ ${total.toFixed(2)}${isOffline ? ' (offline)' : ''}`,
      entityType: 'sale',
      entityId: saleId,
      metadata: { total, isOffline },
    }),

  cashOpened: (sessionId: string, amount: number) =>
    logAudit({
      category: 'cash',
      action: 'cash.open',
      summary: `Caixa aberto — fundo R$ ${amount.toFixed(2)}`,
      entityType: 'cash_session',
      entityId: sessionId,
      metadata: { amount },
    }),

  cashClosed: (sessionId: string, difference?: number) =>
    logAudit({
      category: 'cash',
      action: 'cash.close',
      summary: `Caixa fechado${difference != null ? ` — diferença R$ ${difference.toFixed(2)}` : ''}`,
      severity: difference && Math.abs(difference) > 0.01 ? 'warning' : 'info',
      entityType: 'cash_session',
      entityId: sessionId,
      metadata: { difference },
    }),

  stockAdjusted: (productId: string, productName: string, delta: number) =>
    logAudit({
      category: 'stock',
      action: 'stock.adjust',
      summary: `Estoque ${productName}: ${delta > 0 ? '+' : ''}${delta}`,
      entityType: 'product',
      entityId: productId,
      metadata: { delta, productName },
    }),

  syncBatch: (synced: number, failed: number, mode: string) =>
    logAudit({
      category: 'sync',
      action: 'sync.batch',
      summary: `Sync (${mode}): ${synced} ok, ${failed} falha(s)`,
      severity: failed > 0 ? 'warning' : 'info',
      metadata: { synced, failed, mode },
      source: 'sync',
    }),

  configChanged: (what: string) =>
    logAudit({
      category: 'settings',
      action: 'settings.update',
      summary: `Configuração alterada: ${what}`,
      severity: 'warning',
      metadata: { what },
    }),

  logsCleared: () =>
    logAudit({
      category: 'system',
      action: 'audit.clear',
      summary: 'Logs de auditoria limpos pelo administrador',
      severity: 'critical',
      source: 'system',
    }),

  logsExported: (count: number) =>
    logAudit({
      category: 'system',
      action: 'audit.export',
      summary: `Exportação de ${count} log(s) de auditoria`,
      severity: 'info',
      metadata: { count },
    }),
};
