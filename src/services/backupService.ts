/**
 * Backup / restore local (IndexedDB via erpStorage).
 * Não inclui sessão Supabase nem tokens em sessionStorage.
 */
import { erpStorage } from './storage';

export type BackupFile = {
  version: string;
  exportedAt: string;
  app: string;
  keys: Record<string, unknown>;
};

export function createBackupFile(): BackupFile {
  const snap = erpStorage.exportBackup();
  return {
    ...snap,
    app: 'ubj-commerce',
  };
}

export function downloadBackupFile(filename?: string): BackupFile {
  const data = createBackupFile();
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const name =
    filename ||
    `ubjcommerce-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return data;
}

export async function restoreBackupFromJson(text: string): Promise<void> {
  let parsed: BackupFile;
  try {
    parsed = JSON.parse(text) as BackupFile;
  } catch {
    throw new Error('JSON inválido');
  }
  if (!parsed.keys || typeof parsed.keys !== 'object') {
    throw new Error('Backup sem seção keys');
  }
  await erpStorage.importBackup(parsed);
}

export async function restoreBackupFromFile(file: File): Promise<void> {
  const text = await file.text();
  await restoreBackupFromJson(text);
}

/** Contagens úteis para UI / testes */
export function backupSummary(data: BackupFile): Record<string, number> {
  const k = data.keys || {};
  const len = (x: unknown) => (Array.isArray(x) ? x.length : x == null ? 0 : 1);
  return {
    companies: len(k.erp_companies),
    products: len(k.erp_products),
    sales: len(k.erp_sales),
    customers: len(k.erp_customers),
    outbox: len(k.erp_outbox),
    users: len(k.erp_users),
  };
}
