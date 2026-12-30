import { Page, expect } from '@playwright/test';

export const MASTER_EMAIL = 'admin@ubjcommerce.com';
export const BOOTSTRAP_PIN = 'CHANGE_ME_ON_FIRST_LOGIN';
export const NEW_PASSWORD = 'TestPass#2026Secure';

export async function skipOnboardingStorage(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('erp_onboarding_v1', '1');
      sessionStorage.clear();
    } catch {
      /* ignore */
    }
  });
}

export async function loginAsMaster(page: Page) {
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
    /* already changed */
  }

  if (await page.getByTestId('login-email').isVisible({ timeout: 2_000 }).catch(() => false)) {
    await page.getByTestId('login-email').fill(MASTER_EMAIL);
    await page.getByTestId('login-password').fill(NEW_PASSWORD);
    await page.getByTestId('login-submit').click();
  }

  if (await page.getByTestId('onboarding-wizard').isVisible({ timeout: 2_000 }).catch(() => false)) {
    for (let i = 0; i < 8; i++) {
      if (await page.getByTestId('onboard-skip-defaults').isVisible().catch(() => false)) {
        await page.getByTestId('onboard-skip-defaults').click();
        break;
      }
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

  await expect(page.getByRole('button', { name: /PDV Frente de Caixa|Visão Geral/i }).first()).toBeVisible({
    timeout: 20_000,
  });
}

export async function waitForErpStorage(page: Page) {
  await page.waitForFunction(() => !!(window as unknown as { __erpStorage?: unknown }).__erpStorage, null, {
    timeout: 20_000,
  });
}

export async function flushErpStorage(page: Page) {
  await page.evaluate(async () => {
    const erp = (window as unknown as { __erpStorage: { flush?: () => Promise<void> } }).__erpStorage;
    if (erp.flush) await erp.flush();
  });
}

