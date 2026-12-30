import { test, expect } from '@playwright/test';
import { loginAsMaster, skipOnboardingStorage, waitForErpStorage } from './helpers';

test.describe('Contingência NFC-e', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('offline força modo contingency e marca pendência', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    const result = await page.evaluate(async () => {
      const w = window as unknown as {
        __erpStorage: {
          setOnlineStatus: (o: boolean) => void;
          getCompanies: () => unknown[];
          getBranches: () => unknown[];
          getSales: () => unknown[];
        };
        __fiscal: {
          saveFiscalGatewayConfig: (c: Record<string, unknown>) => void;
          emitNfceForSale: (sale: unknown, company: unknown, branch: unknown) => Promise<{
            ok: boolean;
            mode: string;
            status: string;
            pendingTransmission?: boolean;
            mensagem?: string;
          }>;
        };
      };
      w.__erpStorage.setOnlineStatus(false);
      w.__fiscal.saveFiscalGatewayConfig({
        provider: 'simulated',
        contingencyActive: false,
        contingencyJustification: '',
      });
      const company = w.__erpStorage.getCompanies()[0];
      const branch = w.__erpStorage.getBranches()[0];
      const sale = {
        id: `sale_cont_${Date.now()}`,
        idempotencyKey: `idem_cont_${Date.now()}`,
        total: 25.9,
        items: [{ name: 'Teste', quantity: 1, unitPrice: 25.9, total: 25.9 }],
      };
      const r = await w.__fiscal.emitNfceForSale(sale, company, branch);
      return r;
    });

    expect(result.mode).toBe('contingency');
    expect(String(result.status)).toMatch(/contingencia|offline|simulado/i);
  });

  test('contingência ativa exige justificativa >= 15 chars', async ({ page }) => {
    await loginAsMaster(page);
    await waitForErpStorage(page);

    const result = await page.evaluate(async () => {
      const w = window as unknown as {
        __erpStorage: {
          setOnlineStatus: (o: boolean) => void;
          getCompanies: () => unknown[];
          getBranches: () => unknown[];
        };
        __fiscal: {
          saveFiscalGatewayConfig: (c: Record<string, unknown>) => void;
          emitNfceForSale: (sale: unknown, company: unknown, branch: unknown) => Promise<{
            ok: boolean;
            mode: string;
            mensagem?: string;
          }>;
        };
      };
      w.__erpStorage.setOnlineStatus(true);
      w.__fiscal.saveFiscalGatewayConfig({
        provider: 'focusnfe',
        apiToken: 'fake-token-for-test',
        contingencyActive: true,
        contingencyJustification: 'curta',
      });
      const company = w.__erpStorage.getCompanies()[0];
      const branch = w.__erpStorage.getBranches()[0];
      return w.__fiscal.emitNfceForSale(
        { id: 's1', idempotencyKey: 'i1', total: 1, items: [] },
        company,
        branch
      );
    });

    expect(result.ok).toBe(false);
    expect(result.mensagem || '').toMatch(/15 caracteres/i);
  });
});
