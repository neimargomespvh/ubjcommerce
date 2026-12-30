import { describe, it, expect } from 'vitest';
import {
  can,
  canAccessTab,
  resolvePermissions,
  DEFAULT_PERMISSION_MATRIX,
} from '../services/permissions';
import type { UserProfile } from '../types/erp';
import {
  generateProductKey,
  parseProductKey,
} from '../services/licenseService';

const matrix = DEFAULT_PERMISSION_MATRIX;

function user(role: UserProfile['role'], overrides?: Partial<UserProfile>): UserProfile {
  return {
    id: `u_${role}`,
    name: role,
    email: `${role}@test.local`,
    role,
    isActive: true,
    branchIds: ['branch_matriz'],
    ...overrides,
  };
}

describe('permissões por perfil', () => {
  it('owner acessa tudo', () => {
    const u = user('owner');
    expect(can(u, 'users.manage', matrix)).toBe(true);
    expect(canAccessTab(u, 'financial', matrix)).toBe(true);
    expect(canAccessTab(u, 'company', matrix)).toBe(true);
  });

  it('cashier tem PDV e não tem financeiro/usuários', () => {
    const u = user('cashier');
    expect(can(u, 'pos.access', matrix)).toBe(true);
    expect(canAccessTab(u, 'pos', matrix)).toBe(true);
    expect(canAccessTab(u, 'financial', matrix)).toBe(false);
    expect(canAccessTab(u, 'users', matrix)).toBe(false);
    expect(canAccessTab(u, 'company', matrix)).toBe(false);
  });

  it('salesperson não ajusta estoque', () => {
    const u = user('salesperson');
    expect(can(u, 'pos.access', matrix)).toBe(true);
    expect(can(u, 'stock.adjust', matrix)).toBe(false);
    expect(canAccessTab(u, 'stock', matrix)).toBe(false);
  });

  it('usuário inativo não acessa abas', () => {
    const u = user('cashier', { isActive: false });
    expect(canAccessTab(u, 'pos', matrix)).toBe(false);
    expect(Object.values(resolvePermissions(u, matrix)).every((v) => v === false)).toBe(true);
  });

  it('override concede permissão extra', () => {
    const u = user('cashier', { permissionOverrides: { 'financial.view': true } });
    expect(can(u, 'financial.view', matrix)).toBe(true);
    expect(canAccessTab(u, 'financial', matrix)).toBe(true);
  });
});

describe('chave de produto', () => {
  const cnpj = '18.452.923/0001-44';

  it('gera e valida chave 1Y para o mesmo CNPJ', async () => {
    const key = await generateProductKey(cnpj, '1Y', '2026-12-30');
    expect(key).toMatch(/^UBJ-1Y-20261230-[A-F0-9]{8}$/);
    const parsed = await parseProductKey(key, cnpj);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.plan).toBe('1Y');
      expect(parsed.endDate).toBe('2027-12-30');
    }
  });

  it('rejeita chave de outro CNPJ', async () => {
    const key = await generateProductKey(cnpj, '1Y', '2026-12-30');
    const parsed = await parseProductKey(key, '00.000.000/0000-00');
    expect(parsed.ok).toBe(false);
  });

  it('rejeita formato inválido', async () => {
    const parsed = await parseProductKey('CHAVE-INVALIDA', cnpj);
    expect(parsed.ok).toBe(false);
  });
});
