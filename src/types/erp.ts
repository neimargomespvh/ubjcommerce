export type Role = 'owner' | 'admin' | 'manager' | 'cashier' | 'salesperson' | 'stockist' | 'financial';

export interface Company {
  id: string;
  name: string;
  tradeName: string; // Nome fantasia
  cnpj: string;
  stateRegistration: string; // Inscrição Estadual (IE)
  taxRegime: 'simples_nacional' | 'lucro_presumido' | 'lucro_real';
  address: {
    street: string;
    number: string;
    neighborhood: string;
    city: string;
    state: string;
    zipCode: string;
  };
  phone: string;
  email: string;
  /** Início do contrato de uso do software (YYYY-MM-DD) */
  contractStartDate?: string;
  /** Vencimento do contrato de uso (YYYY-MM-DD). No dia do vencimento o acesso é bloqueado. */
  contractEndDate?: string;
  /** active = em dia; warning tratado em runtime; suspended = bloqueio manual; expired = vencido */
  contractStatus?: 'active' | 'suspended' | 'expired';
  /** Observações / plano comercial */
  contractNotes?: string;
  /** Quem liberou a última renovação (user id) */
  contractRenewedBy?: string;
  contractRenewedAt?: string;
  /** Últimos 4 da chave de produto usada na ativação */
  productKeyLast4?: string;
}

export interface Branch {
  id: string;
  companyId: string;
  code: string;
  name: string;
  isMain: boolean; // Matriz
  cnpj: string;
  city: string;
  state: string;
  address: string;
  phone: string;
}

export interface Warehouse {
  id: string;
  branchId: string;
  companyId: string;
  name: string;
  code: string;
  isDefault: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
  branchId: string;
  pin?: string; // Quick 4-digit PIN for POS login
  isActive?: boolean;
  /** Permissões extras concedidas além do papel (opcional) */
  permissionOverrides?: Partial<Record<PermissionKey, boolean>>;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  /** Força troca de senha no próximo login */
  mustChangePassword?: boolean;
}

/** Chaves de permissão do sistema (módulos + ações sensíveis) */
export type PermissionKey =
  | 'dashboard.view'
  | 'pos.access'
  | 'pos.manage_cash'
  | 'products.view'
  | 'products.edit'
  | 'stock.view'
  | 'stock.adjust'
  | 'sales.view'
  | 'purchases.view'
  | 'purchases.edit'
  | 'financial.view'
  | 'financial.edit'
  | 'customers.view'
  | 'customers.edit'
  | 'fiscal.view'
  | 'sync.view'
  | 'sync.configure'
  | 'architecture.view'
  | 'users.view'
  | 'users.manage'
  | 'permissions.manage'
  | 'audit.view'
  | 'audit.export';

export type PermissionMap = Record<PermissionKey, boolean>;

export interface RoleDefinition {
  role: Role;
  label: string;
  description: string;
  /** Nível hierárquico (maior = mais poder). owner=100 */
  level: number;
}

/** Matriz completa role → permissões (configurável pelo admin) */
export type PermissionMatrix = Record<Role, PermissionMap>;

export interface ProductVariant {
  id: string;
  sku: string;
  barcode: string;
  name: string; // e.g. "Tamanho G / Cor Azul"
  priceOffset: number;
  stock: number;
}

export interface Product {
  id: string;
  companyId: string;
  sku: string;
  barcode: string;
  name: string;
  description?: string;
  category: string;
  brand: string;
  unit: 'UN' | 'CX' | 'KG' | 'LT' | 'M' | 'PAR';
  costPrice: number;
  markupPercent: number;
  salePrice: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
  minStock: number;
  currentStock: number; // Sum across default warehouse
  ncm: string;
  cfop: string;
  csosn: string;
  icmsRate: number;
  pisRate: number;
  cofinsRate: number;
  imageUrl?: string;
  variants?: ProductVariant[];
  isActive: boolean;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  companyId: string;
  branchId: string;
  warehouseId: string;
  productId: string;
  productName: string;
  type: 'sale' | 'purchase' | 'adjustment' | 'transfer_in' | 'transfer_out' | 'loss' | 'return';
  quantityDelta: number; // positive or negative
  previousStock: number;
  newStock: number;
  unitCost: number;
  totalCost: number;
  referenceId?: string; // Sale ID, Purchase ID, etc.
  note: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  companyId: string;
  type: 'individual' | 'corporate'; // PF ou PJ
  name: string;
  tradeName?: string;
  cpfCnpj: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  creditLimit: number;
  outstandingBalance: number;
  totalPurchases: number;
  createdAt: string;
}

export interface Supplier {
  id: string;
  companyId: string;
  name: string;
  tradeName: string;
  cnpj: string;
  ie: string;
  email: string;
  phone: string;
  contactPerson: string;
  city: string;
  state: string;
  createdAt: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  subtotal: number;
  costPrice: number;
}

export type PaymentMethod = 'dinheiro' | 'pix' | 'debito' | 'credito' | 'crediario';

export interface SalePayment {
  id: string;
  method: PaymentMethod;
  amount: number;
  installments?: number;
  cardBrand?: string;
  pixTxId?: string;
  paidAmount?: number;
  changeAmount?: number;
}

export interface Sale {
  id: string; // Global UUID
  companyId: string;
  branchId: string;
  warehouseId: string;
  cashSessionId: string;
  code: string; // e.g. VDN-1049
  type: 'sale' | 'quote' | 'order';
  status: 'completed' | 'quote' | 'canceled' | 'returned';
  items: SaleItem[];
  subtotal: number;
  discountTotal: number;
  total: number;
  totalCost: number;
  grossMargin: number;
  payments: SalePayment[];
  customer?: {
    id?: string;
    name: string;
    cpfCnpj?: string;
  };
  sellerId: string;
  sellerName: string;
  terminalId: string;
  isOffline: boolean;
  syncStatus: 'synced' | 'pending' | 'failed';
  idempotencyKey: string;
  fiscalKey?: string; // 44 digit NFC-e key
  fiscalStatus?: 'emitida' | 'contingencia_offline' | 'pendente';
  fiscalProtocol?: string;
  fiscalQrcodeUrl?: string;
  fiscalDanfeUrl?: string;
  fiscalProvider?: string;
  fiscalRef?: string;
  createdAt: string;
  syncedAt?: string;
}

export interface CashSession {
  id: string;
  companyId: string;
  branchId: string;
  terminalId: string;
  terminalName: string;
  operatorId: string;
  operatorName: string;
  openedAt: string;
  closedAt?: string;
  status: 'open' | 'closed';
  initialAmount: number; // Fundo de troco
  cashSalesTotal: number;
  pixSalesTotal: number;
  cardSalesTotal: number;
  creditSalesTotal: number;
  supplyTotal: number; // Suprimentos
  bleedTotal: number; // Sangrias
  expectedCashTotal: number;
  declaredCashTotal?: number;
  difference?: number; // Quebra / Sobra
  notes?: string;
}

export interface CashMovement {
  id: string;
  sessionId: string;
  companyId: string;
  branchId: string;
  type: 'supply' | 'bleed' | 'sale_payment' | 'closing';
  amount: number;
  reason: string;
  paymentMethod: PaymentMethod;
  performedBy: string;
  createdAt: string;
}

export interface FinancialEntry {
  id: string;
  companyId: string;
  branchId: string;
  type: 'payable' | 'receivable'; // A pagar ou A receber
  category: string;
  description: string;
  entityName: string; // Cliente ou Fornecedor
  documentNumber: string;
  amount: number;
  dueDate: string;
  paidDate?: string;
  status: 'pending' | 'paid' | 'overdue' | 'canceled';
  paymentMethod?: PaymentMethod;
  installmentNumber?: number;
  totalInstallments?: number;
  createdAt: string;
}

export interface OutboxEvent {
  id: string; // local primary key
  uuid: string; // Global UUID
  idempotencyKey: string;
  entity: 'sale' | 'cash_movement' | 'cash_session' | 'stock_movement' | 'customer';
  action: 'insert' | 'update' | 'delete';
  payload: any;
  status: 'pending' | 'syncing' | 'synced' | 'failed' | 'rejected';
  retryCount: number;
  lastError?: string;
  createdAt: string;
  syncedAt?: string;
}

export interface SupabaseConfig {
  projectUrl: string;
  publishableKey: string;
  isConnected: boolean;
  lastTestedAt?: string;
}

/** Nível de severidade do log de auditoria */
export type AuditSeverity = 'info' | 'warning' | 'critical';

/** Categorias de eventos auditáveis */
export type AuditCategory =
  | 'auth'
  | 'user'
  | 'permission'
  | 'sale'
  | 'cash'
  | 'stock'
  | 'product'
  | 'customer'
  | 'financial'
  | 'sync'
  | 'system'
  | 'settings';

export interface AuditLogEntry {
  id: string;
  /** Momento ISO do evento */
  createdAt: string;
  category: AuditCategory;
  action: string;
  severity: AuditSeverity;
  /** Mensagem legível */
  summary: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  branchId?: string;
  branchName?: string;
  companyId?: string;
  entityType?: string;
  entityId?: string;
  /** Dados adicionais (antes/depois, ids, etc.) */
  metadata?: Record<string, unknown>;
  /** Origem: ui | api | sync | system */
  source?: string;
  ipHint?: string;
}
