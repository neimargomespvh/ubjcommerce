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
  const email = page.getByTestId('login-email');
  try {
    await email.waitFor({ state: 'visible', timeout: 12_000 });
  } catch {
    return;
  }
  await email.fill(MASTER_EMAIL);
  await page.getByTestId('login-password').fill(NEW_PASSWORD);
  await page.getByTestId('login-submit').click();
  try {
    await email.waitFor({ state: 'visible', timeout: 2_500 });
    await page.getByTestId('login-password').fill(BOOTSTRAP_PIN);
    await page.getByTestId('login-submit').click();
  } catch {
    /* ok */
  }
  const changeBtn = page.getByTestId('change-password-submit');
  if (await changeBtn.isVisible({ timeout: 2_500 }).catch(() => false)) {
    await page.getByTestId('new-password').fill(NEW_PASSWORD);
    await page.getByTestId('new-password-confirm').fill(NEW_PASSWORD);
    await changeBtn.click();
  }
}

test.describe('Sidebar perfil caixa', () => {
  test.beforeEach(async ({ page }) => {
    await skipOnboardingStorage(page);
  });

  test('Master troca para caixa → PDV visível, Financeiro/Usuários ocultos', async ({ page }) => {
    test.setTimeout(90_000);
    await loginAsMaster(page);
    await waitForErpStorage(page);

    await page.evaluate(async () => {
      const erp = (window as unknown as {
        __erpStorage: {
          getUsers: () => Array<Record<string, unknown>>;
          saveUser: (u: unknown) => void;
          flush?: () => Promise<void>;
        };
      }).__erpStorage;
      const users = erp.getUsers();
      if (!users.find((u) => u.role === 'cashier')) {
        erp.saveUser({
          id: 'usr_cashier_e2e',
          name: 'Operador Caixa',
          email: 'caixa@ubjcommerce.local',
          role: 'cashier',
          companyId: 'comp_01',
          branchId: 'branch_matriz',
          isActive: true,
          createdAt: new Date().toISOString(),
        });
      }
      if (erp.flush) await erp.flush();
    });
    await flushErpStorage(page);

    // Recarrega para App ler lista de usuários atualizada
    await page.goto('/');
    await loginIfNeeded(page);
    await waitForErpStorage(page);

    await expect(page.getByTestId('nav-tab-pos')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('nav-tab-financial')).toBeVisible();
    await expect(page.getByTestId('nav-tab-users')).toBeVisible();

    const switcher = page.getByTestId('nav-user-switch');
    await expect(switcher).toBeVisible();
    const opt = switcher.locator('option').filter({ hasText: 'Operador Caixa' }).first();
    await expect(opt).toBeAttached({ timeout: 10_000 });
    const value = await opt.getAttribute('value');
    expect(value).toBeTruthy();
    await switcher.selectOption(value!);

    await expect(page.getByTestId('nav-tab-pos')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('nav-tab-financial')).toHaveCount(0);
    await expect(page.getByTestId('nav-tab-users')).toHaveCount(0);
    await expect(page.getByTestId('nav-tab-company')).toHaveCount(0);
  });
});
