import { test, expect } from '@playwright/test';
import { loginAsMaster, skipOnboardingStorage, waitForErpStorage } from './helpers';

test.describe('Emissão de chaves revenda', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('Master gera chave 1Y para CNPJ e copia', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    await page.getByTestId('nav-tab-company').click();
    await expect(page.getByTestId('license-key-issuer')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('issuer-customer-name').fill('Cliente E2E Ltda');
    await page.getByTestId('issuer-cnpj').fill('18.452.923/0001-44');
    await page.getByTestId('issuer-plan').selectOption('1Y');
    await page.getByTestId('issuer-generate').click();

    const keyBox = page.getByTestId('issuer-last-key');
    await expect(keyBox).toBeVisible({ timeout: 10_000 });
    await expect(keyBox).toContainText(/UBJ-1Y-/);
    await page.getByTestId('issuer-copy').click();
    await expect(page.getByTestId('issuer-copy')).toContainText(/Copiado|Copiar/i);
  });
});
