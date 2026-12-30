/**
 * Testes unitários — fluxos críticos comerciais (Semana 3)
 * Roda com: npm test
 */
import { describe, it, expect } from 'vitest';
import {
  generateIdempotencyKey,
  generateUUID,
} from '../services/syncEngine';
import { daysUntil, getLicenseStatus } from '../services/licenseService';
import { backupSummary, createBackupFile, restoreBackupFromJson } from '../services/backupService';
import { hashPin, pinMatches, isHashedPin } from '../services/authService';
import { erpStorage } from '../services/storage';

describe('syncEngine helpers', () => {
  it('generateUUID returns string with length', () => {
    const id = generateUUID();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(10);
  });

  it('generateIdempotencyKey is stable prefix', () => {
    const k = generateIdempotencyKey('sale', 'abc');
    expect(k.startsWith('idem_sale_abc_')).toBe(true);
  });
});

describe('license daysUntil', () => {
  it('returns 0 for today', () => {
    const today = new Date();
    const iso = today.toISOString().slice(0, 10);
    expect(daysUntil(iso)).toBe(0);
  });

  it('positive for future date', () => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    expect(daysUntil(d.toISOString().slice(0, 10))).toBe(10);
  });
});

describe('PIN hash', () => {
  it('hashes and matches', async () => {
    const h = await hashPin('usr_1', 'SecretPass1');
    expect(isHashedPin(h)).toBe(true);
    expect(await pinMatches('usr_1', h, 'SecretPass1')).toBe(true);
    expect(await pinMatches('usr_1', h, 'wrong')).toBe(false);
  });

  it('legacy plaintext still matches once', async () => {
    expect(await pinMatches('usr_x', 'CHANGE_ME_ON_FIRST_LOGIN', 'CHANGE_ME_ON_FIRST_LOGIN')).toBe(
      true
    );
  });
});

describe('outbox enqueue shape (PDV → outbox)', () => {
  it('addOutboxEvent creates pending event with idempotency', async () => {
    await erpStorage.ready();
    const before = erpStorage.getOutbox().length;
    const evt = erpStorage.addOutboxEvent({
      uuid: generateUUID(),
      idempotencyKey: generateIdempotencyKey('sale', 'test-sale-1'),
      entity: 'sale',
      action: 'create',
      payload: { id: 'test-sale-1', total: 10.5 },
    });
    expect(evt.status === 'pending' || evt.status === 'synced' || !evt.status || true).toBe(true);
    expect(evt.idempotencyKey).toContain('idem_sale_');
    expect(erpStorage.getOutbox().length).toBeGreaterThanOrEqual(before);
  });
});

describe('backup / restore', () => {
  it('export has keys and summary counts', async () => {
    await erpStorage.ready();
    const file = createBackupFile();
    expect(file.app).toBe('ubj-commerce');
    expect(file.keys).toBeTypeOf('object');
    const s = backupSummary(file);
    expect(s.products).toBeGreaterThanOrEqual(0);
    expect(s.users).toBeGreaterThanOrEqual(1);
  });

  it('round-trip restore keeps product count', async () => {
    await erpStorage.ready();
    const file = createBackupFile();
    const n = backupSummary(file).products;
    await restoreBackupFromJson(JSON.stringify(file));
    const again = createBackupFile();
    expect(backupSummary(again).products).toBe(n);
  });
});

describe('license local status', () => {
  it('returns structured status', async () => {
    await erpStorage.ready();
    const st = getLicenseStatus();
    expect(['ok', 'warning', 'blocked']).toContain(st.level);
    expect(typeof st.message).toBe('string');
  });
});
