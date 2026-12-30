import type {
  PermissionKey,
  PermissionMap,
  PermissionMatrix,
  Role,
  RoleDefinition,
  UserProfile,
} from '../types/erp';

export const ALL_PERMISSION_KEYS: PermissionKey[] = [
  'dashboard.view',
  'pos.access',
  'pos.manage_cash',
  'products.view',
  'products.edit',
  'stock.view',
  'stock.adjust',
  'sales.view',
  'purchases.view',
  'purchases.edit',
  'financial.view',
  'financial.edit',
  'customers.view',
  'customers.edit',
  'fiscal.view',
  'sync.view',
  'sync.configure',
  'architecture.view',
  'users.view',
  'users.manage',
  'permissions.manage',
  'audit.view',
  'audit.export',
];

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  'dashboard.view': 'Ver dashboard',
  'pos.access': 'Acessar PDV',
  'pos.manage_cash': 'Abrir/fechar caixa e sangrias',
  'products.view': 'Ver produtos',
  'products.edit': 'Criar/editar produtos',
  'stock.view': 'Ver estoque',
  'stock.adjust': 'Ajustar estoque',
  'sales.view': 'Ver vendas e pedidos',
  'purchases.view': 'Ver compras',
  'purchases.edit': 'Registrar compras',
  'financial.view': 'Ver financeiro',
  'financial.edit': 'Lançar financeiro',
  'customers.view': 'Ver clientes/fornecedores',
  'customers.edit': 'Editar clientes/fornecedores',
  'fiscal.view': 'Módulo fiscal',
  'sync.view': 'Ver sincronização',
  'sync.configure': 'Configurar Supabase / sync',
  'architecture.view': 'Ver arquitetura',
  'users.view': 'Ver usuários',
  'users.manage': 'Cadastrar/editar usuários',
  'permissions.manage': 'Configurar permissões por função',
  'audit.view': 'Ver logs e relatórios de auditoria',
  'audit.export': 'Exportar logs de auditoria',
};

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  { role: 'owner', label: 'Proprietário', description: 'Acesso total ao sistema', level: 100 },
  { role: 'admin', label: 'Administrador', description: 'Gestão completa, exceto transferir ownership', level: 90 },
  { role: 'manager', label: 'Gerente', description: 'Operação da loja, estoque e equipe limitada', level: 70 },
  { role: 'financial', label: 'Financeiro', description: 'Contas a pagar/receber e relatórios', level: 60 },
  { role: 'stockist', label: 'Estoquista', description: 'Produtos, estoque e compras', level: 50 },
  { role: 'salesperson', label: 'Vendedor', description: 'Vendas, clientes e consulta de produtos', level: 40 },
  { role: 'cashier', label: 'Caixa', description: 'PDV e operações de caixa', level: 30 },
];

function allTrue(): PermissionMap {
  return Object.fromEntries(ALL_PERMISSION_KEYS.map((k) => [k, true])) as PermissionMap;
}

function pick(keys: PermissionKey[]): PermissionMap {
  const base = Object.fromEntries(ALL_PERMISSION_KEYS.map((k) => [k, false])) as PermissionMap;
  keys.forEach((k) => {
    base[k] = true;
  });
  return base;
}

/** Matriz padrão de fábrica (admin pode sobrescrever e persistir) */
export const DEFAULT_PERMISSION_MATRIX: PermissionMatrix = {
  owner: allTrue(),
  admin: {
    ...allTrue(),
    // admin não “vende” ownership implícito — mas tem permissions.manage
  },
  manager: pick([
    'dashboard.view',
    'pos.access',
    'pos.manage_cash',
    'products.view',
    'products.edit',
    'stock.view',
    'stock.adjust',
    'sales.view',
    'purchases.view',
    'purchases.edit',
    'financial.view',
    'customers.view',
    'customers.edit',
    'fiscal.view',
    'sync.view',
    'users.view',
    'audit.view',
  ]),
  financial: pick([
    'dashboard.view',
    'sales.view',
    'financial.view',
    'financial.edit',
    'customers.view',
    'fiscal.view',
  ]),
  stockist: pick([
    'dashboard.view',
    'products.view',
    'products.edit',
    'stock.view',
    'stock.adjust',
    'purchases.view',
    'purchases.edit',
  ]),
  salesperson: pick([
    'dashboard.view',
    'pos.access',
    'products.view',
    'sales.view',
    'customers.view',
    'customers.edit',
  ]),
  cashier: pick([
    'dashboard.view',
    'pos.access',
    'pos.manage_cash',
    'products.view',
    'sales.view',
    'customers.view',
  ]),
};

/** Mapeia aba da sidebar → permissão mínima para ver o módulo */
export const TAB_PERMISSION: Record<string, PermissionKey> = {
  dashboard: 'dashboard.view',
  pos: 'pos.access',
  products: 'products.view',
  stock: 'stock.view',
  sales: 'sales.view',
  purchases: 'purchases.view',
  financial: 'financial.view',
  customers: 'customers.view',
  fiscal: 'fiscal.view',
  sync: 'sync.view',
  architecture: 'architecture.view',
  users: 'users.view',
  audit: 'audit.view',
  company: 'users.manage',
};

export function resolvePermissions(
  user: UserProfile | null | undefined,
  matrix: PermissionMatrix
): PermissionMap {
  if (!user) {
    return Object.fromEntries(ALL_PERMISSION_KEYS.map((k) => [k, false])) as PermissionMap;
  }
  if (user.isActive === false) {
    return Object.fromEntries(ALL_PERMISSION_KEYS.map((k) => [k, false])) as PermissionMap;
  }

  const rolePerms = { ...(matrix[user.role] || DEFAULT_PERMISSION_MATRIX[user.role] || pick([])) };

  // Owner sempre full access (segurança: não pode ser rebaixado via matriz)
  if (user.role === 'owner') {
    return allTrue();
  }

  if (user.permissionOverrides) {
    for (const [key, value] of Object.entries(user.permissionOverrides)) {
      if (value !== undefined && key in rolePerms) {
        rolePerms[key as PermissionKey] = value;
      }
    }
  }

  return rolePerms;
}

export function can(
  user: UserProfile | null | undefined,
  permission: PermissionKey,
  matrix: PermissionMatrix
): boolean {
  return Boolean(resolvePermissions(user, matrix)[permission]);
}

export function canAccessTab(
  user: UserProfile | null | undefined,
  tab: string,
  matrix: PermissionMatrix
): boolean {
  if (!user || user.isActive === false) return false;
  // Empresas & Contrato: Master e quem gerencia usuários
  if (tab === 'company') {
    return user.role === 'owner' || user.role === 'admin' || can(user, 'users.manage', matrix);
  }
  const key = TAB_PERMISSION[tab];
  if (!key) return false;
  return can(user, key, matrix);
}

export function roleLabel(role: Role): string {
  return ROLE_DEFINITIONS.find((r) => r.role === role)?.label || role;
}

export function roleLevel(role: Role): number {
  return ROLE_DEFINITIONS.find((r) => r.role === role)?.level ?? 0;
}

/**
 * Um usuário só pode gerenciar outro se tiver nível estritamente maior
 * (owner > admin > manager > ...). Owner gerencia todos.
 */
export function canManageUser(actor: UserProfile, target: UserProfile): boolean {
  if (actor.isActive === false) return false;
  if (actor.role === 'owner') return true;
  if (target.role === 'owner') return false;
  return roleLevel(actor.role) > roleLevel(target.role);
}
