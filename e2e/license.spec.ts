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
    return; // já autenticado
  }
  await email.fill(MASTER_EMAIL);
  await page.getByTestId('login-password').fill(NEW_PASSWORD);
  await page.getByTestId('login-submit').click();
  // senha bootstrap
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

test.describe('Bloqueio de licença', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('contrato vencido → tela de bloqueio → Master renova', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    await page.evaluate(async () => {
      const erp = (window as unknown as {
        __erpStorage: {
          getCompanies: () => Array<Record<string, unknown>>;
          saveCompany: (c: unknown) => void;
          flush?: () => Promise<void>;
        };
      }).__erpStorage;
      const c = erp.getCompanies()[0];
      erp.saveCompany({ ...c, contractEndDate: '2020-01-01', contractStatus: 'expired' });
      if (erp.flush) await erp.flush();
    });
    await flushErpStorage(page);

    await page.goto('/');
    await loginIfNeeded(page);

    await expect(page.getByTestId('license-block-screen')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId('license-block-title')).toContainText(/bloqueado/i);

    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    await page.getByTestId('license-renew-date').fill(nextYear.toISOString().slice(0, 10));
    await page.getByTestId('license-renew-submit').click();

    await expect(page.getByTestId('license-block-screen')).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /PDV Frente de Caixa/i })).toBeVisible({
      timeout: 15_000,
    });
  });
});
