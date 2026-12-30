import { test, expect } from '@playwright/test';
import { loginAsMaster, skipOnboardingStorage, waitForErpStorage } from './helpers';

test.describe('Outbox / sync', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('evento pending → processOutbox demo → ACK', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    const result = await page.evaluate(async () => {
      const w = window as unknown as {
        __erpStorage: {
          setOnlineStatus: (o: boolean) => void;
          getOutbox: () => Array<{ status: string; uuid?: string }>;
        };
        __syncEngine: {
          queueEvent: (
            entity: string,
            action: string,
            uuid: string,
            payload: Record<string, unknown>
          ) => void;
          processOutbox: () => Promise<{
            syncedCount: number;
            failedCount: number;
            mode: string;
            totalProcessed: number;
          }>;
        };
      };
      w.__erpStorage.setOnlineStatus(true);
      const id = `sale_e2e_${Date.now()}`;
      w.__syncEngine.queueEvent('sale', 'insert', id, {
        id,
        total: 10.5,
        idempotencyKey: `idem_${id}`,
      });
      const before = w.__erpStorage.getOutbox().filter((e) => e.uuid === id).length;
      const res = await w.__syncEngine.processOutbox();
      const pending = w.__erpStorage
        .getOutbox()
        .filter((e) => e.uuid === id && (e.status === 'pending' || e.status === 'failed')).length;
      const synced = w.__erpStorage
        .getOutbox()
        .filter((e) => e.uuid === id && e.status === 'synced').length;
      return { before, ...res, pending, synced, id };
    });

    expect(result.before).toBe(1);
    expect(result.mode).toBe('demo');
    expect(result.syncedCount).toBeGreaterThan(0);
    expect(result.pending).toBe(0);
    expect(result.synced).toBe(1);
  });

  test('offline impede processOutbox', async ({ page }) => {
    await loginAsMaster(page);
    await waitForErpStorage(page);

    const res = await page.evaluate(async () => {
      const w = window as unknown as {
        __erpStorage: { setOnlineStatus: (o: boolean) => void };
        __syncEngine: {
          queueEvent: (e: string, a: string, u: string, p: Record<string, unknown>) => void;
          processOutbox: () => Promise<{ mode: string; totalProcessed: number }>;
        };
      };
      w.__erpStorage.setOnlineStatus(false);
      w.__syncEngine.queueEvent('sale', 'insert', `sale_off_${Date.now()}`, { total: 1 });
      return w.__syncEngine.processOutbox();
    });

    expect(res.mode).toBe('offline');
    expect(res.totalProcessed).toBe(0);
  });
});
