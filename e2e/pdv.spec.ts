import { test, expect } from '@playwright/test';

const MASTER_EMAIL = 'admin@ubjcommerce.com';
const BOOTSTRAP_PIN = 'CHANGE_ME_ON_FIRST_LOGIN';
const NEW_PASSWORD = 'TestPass#2026Secure';

test.describe('PDV E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('erp_onboarding_v1', '1');
        sessionStorage.clear();
      } catch {
        /* ignore */
      }
    });
  });

  test('login → PDV → venda dinheiro → cupom', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/');

    await expect(page.getByTestId('login-email')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('login-email').fill(MASTER_EMAIL);
    await page.getByTestId('login-password').fill(BOOTSTRAP_PIN);
    await page.getByTestId('login-submit').click();

    const changeBtn = page.getByTestId('change-password-submit');
    try {
      await changeBtn.waitFor({ state: 'visible', timeout: 4_000 });
      await page.getByTestId('new-password').fill(NEW_PASSWORD);
      await page.getByTestId('new-password-confirm').fill(NEW_PASSWORD);
      await changeBtn.click();
    } catch {
      /* senha já trocada em run anterior no mesmo profile browser */
    }

    // Se ainda bootstrap falhar com senha nova, tenta de novo
    if (await page.getByTestId('login-email').isVisible({ timeout: 2_000 }).catch(() => false)) {
      await page.getByTestId('login-email').fill(MASTER_EMAIL);
      await page.getByTestId('login-password').fill(NEW_PASSWORD);
      await page.getByTestId('login-submit').click();
    }

    if (await page.getByTestId('onboarding-wizard').isVisible({ timeout: 2_000 }).catch(() => false)) {
      for (let i = 0; i < 6; i++) {
        if (await page.getByTestId('onboard-skip-cloud').isVisible().catch(() => false)) {
          await page.getByTestId('onboard-skip-cloud').check();
        }
        if (await page.getByTestId('onboard-finish').isVisible().catch(() => false)) {
          await page.getByTestId('onboard-finish').click();
          break;
        }
        if (await page.getByTestId('onboard-next').isVisible().catch(() => false)) {
          await page.getByTestId('onboard-next').click();
        }
      }
    }

    // Aguarda shell logado
    await expect(page.getByRole('button', { name: /PDV Frente de Caixa/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: /PDV Frente de Caixa/i }).click();

    // Produto seed (nome do storage)
    const productBtn = page.getByRole('button', { name: /Café|Refrigerante|Detergente|Martelo|Papel/i }).first();
    await expect(productBtn).toBeVisible({ timeout: 15_000 });
    await productBtn.click();

    // Finalizar
    const checkout = page.getByTestId('pos-checkout');
    if (await checkout.isVisible().catch(() => false)) {
      await checkout.click();
    } else {
      await page.keyboard.press('F8');
    }

    await expect(page.getByTestId('pos-confirm-sale')).toBeVisible({ timeout: 10_000 });
    await page.getByTestId('pos-confirm-sale').click();

    // Recibo
    const fechar = page.getByRole('button', { name: /^Fechar$/i });
    await expect(fechar).toBeVisible({ timeout: 15_000 });
    await fechar.click();
  });
});
