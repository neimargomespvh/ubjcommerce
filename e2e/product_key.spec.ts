import { test, expect } from '@playwright/test';
import {
  loginAsMaster,
  skipOnboardingStorage,
  waitForErpStorage,
  flushErpStorage,
  MASTER_EMAIL,
  NEW_PASSWORD,
  BOOTSTRAP_PIN,
} from './helpers';

async function loginIfNeeded(page: import('@playwright/test').Page) {
  await page.waitForLoadState('domcontentloaded');
  const email = page.getByTestId('login-email');
  try {
    await email.waitFor({ state: 'visible', timeout: 15_000 });
  } catch {
    return;
  }
  await email.fill(MASTER_EMAIL);
  await page.getByTestId('login-password').fill(NEW_PASSWORD);
  await page.getByTestId('login-submit').click();
  try {
    await email.waitFor({ state: 'visible', timeout: 3_000 });
    await page.getByTestId('login-password').fill(BOOTSTRAP_PIN);
    await page.getByTestId('login-submit').click();
  } catch {
    /* ok */
  }
  const changeBtn = page.getByTestId('change-password-submit');
  if (await changeBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await page.getByTestId('new-password').fill(NEW_PASSWORD);
    await page.getByTestId('new-password-confirm').fill(NEW_PASSWORD);
    await changeBtn.click();
  }
}

test.describe('Chave de produto', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('gera chave, expira contrato e reativa pela tela de bloqueio', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    const key = await page.evaluate(async () => {
      const w = window as unknown as {
        __erpStorage: {
          getCompanies: () => Array<{ id: string; cnpj: string }>;
          saveCompany: (c: unknown) => void;
          flush?: () => Promise<void>;
        };
        __license: {
          generateProductKey: (cnpj: string, plan: string, anchor?: string) => Promise<string>;
        };
      };
      const c = w.__erpStorage.getCompanies()[0];
      const k = await w.__license.generateProductKey(c.cnpj, '1Y');
      w.__erpStorage.saveCompany({
        ...c,
        contractEndDate: '2020-01-01',
        contractStatus: 'expired',
      });
      if (w.__erpStorage.flush) await w.__erpStorage.flush();
      return k;
    });
    expect(key).toMatch(/^UBJ-1Y-/);
    await flushErpStorage(page);

    await page.goto('/');
    await loginIfNeeded(page);

    await expect(page.getByTestId('license-block-screen')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId('license-activation-panel')).toBeVisible();
    await page.getByTestId('license-product-key').fill(key);
    await page.getByTestId('license-activate-submit').click();

    await expect(page.getByTestId('license-block-screen')).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /PDV Frente de Caixa/i })).toBeVisible({
      timeout: 15_000,
    });
  });
});
