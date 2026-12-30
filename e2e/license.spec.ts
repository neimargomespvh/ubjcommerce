import { test, expect } from '@playwright/test';
import { loginAsMaster, skipOnboardingStorage, waitForErpStorage } from './helpers';

test.describe('Bloqueio de licença', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('contrato vencido → tela de bloqueio → Master renova', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    // Força vencimento no storage em memória (DEV hook)
    await page.evaluate(() => {
      const erp = (window as unknown as { __erpStorage: {
        getCompanies: () => Array<{ id: string; contractEndDate?: string; contractStatus?: string }>;
        saveCompany: (c: unknown) => void;
      } }).__erpStorage;
      const c = erp.getCompanies()[0];
      erp.saveCompany({
        ...c,
        contractEndDate: '2020-01-01',
        contractStatus: 'expired',
      });
    });

    // Recarrega para App reavaliar licença
    await page.reload();
    // sessão de aba pode exigir login de novo
    if (await page.getByTestId('login-email').isVisible({ timeout: 5_000 }).catch(() => false)) {
      await page.getByTestId('login-email').fill('admin@ubjcommerce.com');
      await page.getByTestId('login-password').fill('TestPass#2026Secure');
      await page.getByTestId('login-submit').click();
      // se bootstrap ainda valer
      if (await page.getByTestId('login-email').isVisible({ timeout: 2_000 }).catch(() => false)) {
        await page.getByTestId('login-password').fill('CHANGE_ME_ON_FIRST_LOGIN');
        await page.getByTestId('login-submit').click();
        const changeBtn = page.getByTestId('change-password-submit');
        if (await changeBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
          await page.getByTestId('new-password').fill('TestPass#2026Secure');
          await page.getByTestId('new-password-confirm').fill('TestPass#2026Secure');
          await changeBtn.click();
        }
      }
    }

    await expect(page.getByTestId('license-block-screen')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('license-block-title')).toContainText(/bloqueado/i);

    // Renova para daqui a 1 ano
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const iso = nextYear.toISOString().slice(0, 10);
    await page.getByTestId('license-renew-date').fill(iso);
    await page.getByTestId('license-renew-submit').click();

    // Volta ao shell do app
    await expect(page.getByTestId('license-block-screen')).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /PDV Frente de Caixa/i })).toBeVisible({
      timeout: 15_000,
    });
  });
});

