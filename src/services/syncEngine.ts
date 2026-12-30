/**
 * Motor de sincronização Outbox (local-first).
 * - Enfileira eventos localmente
 * - Quando online + Supabase configurado: envia para o backend com idempotência
 * - Fallback: simula ACK se não houver backend (modo demo)
 */
import { erpStorage } from './storage';
import { getSupabase, isSupabaseConfigured } from './supabaseClient';
import type { OutboxEvent, Sale } from '../types/erp';
import { audit } from './auditLogger';

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateIdempotencyKey(prefix: string, id: string): string {
  return `idem_${prefix}_${id}_${Date.now()}`;
}

export interface SyncResult {
  totalProcessed: number;
  syncedCount: number;
  failedCount: number;
  mode: 'supabase' | 'demo' | 'offline';
  details: {
    eventId: string;
    entity: string;
    uuid: string;
    status: 'synced' | 'failed' | 'rejected';
    message?: string;
  }[];
}

function mapEntityToTable(entity: OutboxEvent['entity']): string | null {
  switch (entity) {
    case 'sale':
      return 'sales';
    case 'cash_session':
      return 'cash_sessions';
    case 'cash_movement':
      return 'cash_movements';
    case 'stock_movement':
      return 'stock_movements';
    case 'customer':
      return 'customers';
    default:
      return null;
  }
}

/** Converte payload local (camelCase) para colunas snake_case básicas. */
function toDbRow(entity: OutboxEvent['entity'], payload: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = { ...payload };

  // Normalize common fields
  if (payload.id) row.id = payload.id;
  if (payload.companyId) row.company_id = payload.companyId;
  if (payload.branchId) row.branch_id = payload.branchId;
  if (payload.warehouseId) row.warehouse_id = payload.warehouseId;
  if (payload.productId) row.product_id = payload.productId;
  if (payload.customerId) row.customer_id = payload.customerId;
  if (payload.operatorId) row.operator_id = payload.operatorId;
  if (payload.createdAt) row.created_at = payload.createdAt;
  if (payload.updatedAt) row.updated_at = payload.updatedAt;

  if (entity === 'sale') {
    // Sales no schema costumam ser complexas; envia payload JSON auxiliar se existir coluna
    row.payload_json = payload;
  }

  return row;
}

class SyncEngine {
  private isSyncing = false;
  private listeners: (() => void)[] = [];

  subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  queueEvent(
    entity: OutboxEvent['entity'],
    action: OutboxEvent['action'],
    uuid: string,
    payload: Record<string, unknown>
  ): OutboxEvent {
    const idempotencyKey =
      (payload.idempotencyKey as string) || generateIdempotencyKey(entity, uuid);
    const event = erpStorage.addOutboxEvent({
      uuid,
      idempotencyKey,
      entity,
      action,
      payload,
    });
    this.notify();

    if (erpStorage.isOnline()) {
      setTimeout(() => void this.processOutbox(), 400);
    }

    return event;
  }

  async processOutbox(): Promise<SyncResult> {
    const empty = (mode: SyncResult['mode']): SyncResult => ({
      totalProcessed: 0,
      syncedCount: 0,
      failedCount: 0,
      mode,
      details: [],
    });

    if (this.isSyncing) {
      return empty(isSupabaseConfigured() ? 'supabase' : 'demo');
    }

    if (!erpStorage.isOnline()) {
      return {
        ...empty('offline'),
        details: [
          {
            eventId: '',
            entity: '',
            uuid: '',
            status: 'failed',
            message: 'Dispositivo em modo Offline',
          },
        ],
      };
    }

    const events = erpStorage
      .getOutbox()
      .filter((e) => (e.status === 'pending' || e.status === 'failed' || e.status === 'syncing') && (e.retryCount || 0) < 10)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    if (events.length === 0) {
      return empty(isSupabaseConfigured() ? 'supabase' : 'demo');
    }

    this.isSyncing = true;
    this.notify();

    const useSupabase = isSupabaseConfigured();
    const result: SyncResult = {
      totalProcessed: events.length,
      syncedCount: 0,
      failedCount: 0,
      mode: useSupabase ? 'supabase' : 'demo',
      details: [],
    };

    try {
      for (const event of events) {
        if (!erpStorage.isOnline()) {
          erpStorage.updateOutboxEvent(event.id, {
            status: 'failed',
            lastError: 'Queda de conexão durante transmissão do lote',
            retryCount: event.retryCount + 1,
          });
          result.failedCount++;
          result.details.push({
            eventId: event.id,
            entity: event.entity,
            uuid: event.uuid,
            status: 'failed',
            message: 'Queda de conexão',
          });
          break;
        }

        erpStorage.updateOutboxEvent(event.id, { status: 'syncing' });
        this.notify();

        try {
          if (useSupabase) {
            await this.pushToSupabase(event);
          } else {
            // Modo demonstração: simula latência e ACK
            await new Promise((r) => setTimeout(r, 250));
          }

          const now = new Date().toISOString();
          erpStorage.updateOutboxEvent(event.id, {
            status: 'synced',
            syncedAt: now,
            lastError: undefined,
          });

          if (event.entity === 'sale') {
            const sales = erpStorage.getSales();
            const sale = sales.find((s) => s.id === event.uuid);
            if (sale) {
              sale.syncStatus = 'synced';
              sale.syncedAt = now;
              erpStorage.saveSale(sale);
            }
          }

          result.syncedCount++;
          result.details.push({
            eventId: event.id,
            entity: event.entity,
            uuid: event.uuid,
            status: 'synced',
            message: useSupabase
              ? 'Confirmado no Supabase (ACK)'
              : 'ACK simulado (configure Supabase para sync real)',
          });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          erpStorage.updateOutboxEvent(event.id, {
            status: 'failed',
            lastError: message,
            retryCount: event.retryCount + 1,
          });
          result.failedCount++;
          result.details.push({
            eventId: event.id,
            entity: event.entity,
            uuid: event.uuid,
            status: 'failed',
            message,
          });
        }
      }
    } finally {
      this.isSyncing = false;
      this.notify();
    }

    if (result.totalProcessed > 0) {
      audit.syncBatch(result.syncedCount, result.failedCount, result.mode);
    }

    return result;
  }

  /**
   * Envia um evento para o Supabase com registro de idempotência em sync_receipts.
   */
  private async pushToSupabase(event: OutboxEvent): Promise<void> {
    const client = getSupabase();
    if (!client) {
      throw new Error('Cliente Supabase indisponível');
    }

    // 1) Idempotência: se já existe receipt, considera sucesso
    const { data: existing, error: receiptReadError } = await client
      .from('sync_receipts')
      .select('id')
      .eq('idempotency_key', event.idempotencyKey)
      .maybeSingle();

    if (receiptReadError && receiptReadError.code !== 'PGRST116') {
      // PGRST116 = no rows; outros erros são reais
      // Tabela pode não existir ainda
      if (
        receiptReadError.code === '42P01' ||
        receiptReadError.message?.includes('does not exist')
      ) {
        throw new Error(
          'Tabela sync_receipts inexistente. Aplique a migration SQL no painel Supabase.'
        );
      }
      // Continua se for erro de RLS sem sessão — tenta mesmo assim o upsert
      console.warn('[sync] leitura sync_receipts:', receiptReadError.message);
    }

    if (existing?.id) {
      return; // já processado
    }

    const table = mapEntityToTable(event.entity);
    const companyId =
      (event.payload?.companyId as string) ||
      erpStorage.getCurrentBranch()?.companyId ||
      null;

    // 2) Upsert da entidade (quando houver tabela mapeada)
    if (table && event.action !== 'delete') {
      const row = toDbRow(event.entity, event.payload || {});
      // Remove campos que não existem no schema para evitar erro 400 genérico
      // Preferimos gravar o payload completo em uma abordagem híbrida:
      // tenta upsert; se falhar por coluna, registra só o receipt + log.
      const { error: upsertError } = await client.from(table).upsert(row, {
        onConflict: 'id',
        ignoreDuplicates: false,
      });

      if (upsertError) {
        // Não bloqueia o fluxo se o schema local divergir: registra receipt + erro detalhado
        console.warn(`[sync] upsert ${table}:`, upsertError.message);
        // Para vendas, o schema pode exigir colunas específicas — falha explícita
        if (event.entity === 'sale') {
          // Tenta gravar apenas campos mínimos se o payload completo falhar
          const minimal = {
            id: event.uuid,
            company_id: companyId,
            branch_id: event.payload?.branchId,
            total: event.payload?.total ?? event.payload?.grandTotal,
            status: event.payload?.status ?? 'completed',
            created_at: event.payload?.createdAt ?? new Date().toISOString(),
          };
          const { error: minErr } = await client.from(table).upsert(minimal, {
            onConflict: 'id',
          });
          if (minErr) {
            throw new Error(`Falha ao sincronizar venda: ${minErr.message}`);
          }
        } else {
          throw new Error(`Falha ao sincronizar ${table}: ${upsertError.message}`);
        }
      }
    } else if (table && event.action === 'delete') {
      const { error: delError } = await client.from(table).delete().eq('id', event.uuid);
      if (delError) {
        throw new Error(`Falha ao excluir ${table}: ${delError.message}`);
      }
    }

    // 3) Receipt de sincronização (idempotência)
    const terminalId =
      (event.payload?.terminalId as string) ||
      erpStorage.getActiveCashSession()?.terminalId ||
      'web-terminal';

    const { error: receiptError } = await client.from('sync_receipts').insert({
      company_id: companyId,
      terminal_id: terminalId,
      idempotency_key: event.idempotencyKey,
      entity_type: event.entity,
      entity_uuid: event.uuid,
    });

    if (receiptError) {
      // Conflito de unique = já sincronizado por outro processo
      if (receiptError.code === '23505') {
        return;
      }
      throw new Error(`Falha ao registrar receipt: ${receiptError.message}`);
    }
  }

  async retryItem(eventId: string): Promise<boolean> {
    const event = erpStorage.getOutbox().find((e) => e.id === eventId);
    if (!event) return false;

    erpStorage.updateOutboxEvent(eventId, { status: 'pending', lastError: undefined });
    this.notify();
    await this.processOutbox();
    return true;
  }

  getIsSyncing(): boolean {
    return this.isSyncing;
  }
}

export const syncEngine = new SyncEngine();
