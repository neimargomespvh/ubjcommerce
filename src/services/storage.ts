import {
  Company,
  Branch,
  Warehouse,
  UserProfile,
  Product,
  StockMovement,
  Customer,
  Supplier,
  Sale,
  CashSession,
  CashMovement,
  FinancialEntry,
  OutboxEvent,
  SupabaseConfig,
  PermissionMatrix,
  Role,
  AuditLogEntry,
} from '../types/erp';
import { idbGet, idbSet, idbSetMany } from './idb';
import { DEFAULT_PERMISSION_MATRIX } from './permissions';

export const STORAGE_KEYS = {
  COMPANIES: 'erp_companies',
  BRANCHES: 'erp_branches',
  WAREHOUSES: 'erp_warehouses',
  USERS: 'erp_users',
  CURRENT_USER: 'erp_current_user',
  CURRENT_BRANCH: 'erp_current_branch',
  PRODUCTS: 'erp_products',
  STOCK_MOVEMENTS: 'erp_stock_movements',
  CUSTOMERS: 'erp_customers',
  SUPPLIERS: 'erp_suppliers',
  SALES: 'erp_sales',
  CASH_SESSIONS: 'erp_cash_sessions',
  CASH_MOVEMENTS: 'erp_cash_movements',
  FINANCIAL: 'erp_financial',
  OUTBOX: 'erp_outbox',
  SUPABASE_CONFIG: 'erp_supabase_config',
  IS_NETWORK_ONLINE: 'erp_is_network_online',
  PERMISSION_MATRIX: 'erp_permission_matrix',
  AUDIT_LOGS: 'erp_audit_logs',
  FISCAL_CONFIG: 'erp_fiscal_config',
  FISCAL_DOCS: 'erp_fiscal_docs',
  HELD_SALES: 'erp_held_sales',
};

// Initial Seed Data (Brazilian Multiloja Retail & Wholesale)
const DEFAULT_COMPANY: Company = {
  id: 'comp_01',
  name: 'UbjCommerce Ltda',
  tradeName: 'UbjCommerce',
  cnpj: '18.452.923/0001-44',
  stateRegistration: '112.984.321.009',
  taxRegime: 'simples_nacional',
  address: {
    street: 'Av. das Indústrias Comerciais',
    number: '1250',
    neighborhood: 'Distrito Industrial',
    city: 'Porto Velho',
    state: 'RO',
    zipCode: '76801-000',
  },
  phone: '(69) 3221-8800',
  email: 'contato@ubjcommerce.com',
  contractStartDate: new Date().toISOString().slice(0, 10),
  // Padrão: 1 ano — Master ajusta em Empresas & Contrato
  contractEndDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  contractStatus: 'active',
  contractNotes: 'Licença comercial UbjCommerce',
};

const DEFAULT_BRANCHES: Branch[] = [
  {
    id: 'branch_matriz',
    companyId: 'comp_01',
    code: 'FIL-01',
    name: 'Filial 01 - Matriz Centro',
    isMain: true,
    cnpj: '18.452.923/0001-44',
    city: 'Porto Velho',
    state: 'RO',
    address: 'Av. Sete de Setembro, 450 - Centro',
    phone: '(69) 3221-8801',
  },
  {
    id: 'branch_shopping',
    companyId: 'comp_01',
    code: 'FIL-02',
    name: 'Filial 02 - Loja Zona Sul',
    isMain: false,
    cnpj: '18.452.923/0002-25',
    city: 'Porto Velho',
    state: 'RO',
    address: 'Av. Jatuarana, 1890 - Nova Floresta',
    phone: '(69) 3225-4422',
  },
];

const DEFAULT_WAREHOUSES: Warehouse[] = [
  {
    id: 'wh_centro_geral',
    branchId: 'branch_matriz',
    companyId: 'comp_01',
    name: 'Almoxarifado Geral & Balcão',
    code: 'ALM-01',
    isDefault: true,
  },
  {
    id: 'wh_zona_sul',
    branchId: 'branch_shopping',
    companyId: 'comp_01',
    name: 'Depósito Loja Zona Sul',
    code: 'DEP-02',
    isDefault: true,
  },
];

/** E-mail padrão do Master (sem senha em texto no código) */
export const MASTER_EMAIL = 'admin@ubjcommerce.com';

/**
 * Senha inicial só no primeiro boot. Após o primeiro login o Master DEVE trocar.
 * Nunca reaplicada em getUsers() — o PIN salvo no storage prevalece.
 * Hash SHA-256 simples no cliente (melhor: Supabase Auth / Argon2 no servidor).
 */
const BOOTSTRAP_MASTER_PIN = 'CHANGE_ME_ON_FIRST_LOGIN';

const DEFAULT_USERS: UserProfile[] = [
  {
    id: 'usr_master',
    name: 'Master Admin',
    email: MASTER_EMAIL,
    role: 'owner',
    companyId: 'comp_01',
    branchId: 'branch_matriz',
    pin: BOOTSTRAP_MASTER_PIN,
    isActive: true,
    mustChangePassword: true,
    createdAt: new Date().toISOString(),
  } as UserProfile,
];

const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 'prod_01',
    companyId: 'comp_01',
    sku: 'REF-CAF-500',
    barcode: '7891000100101',
    name: 'Café Torrado e Moído Tradicional 500g',
    category: 'Alimentos',
    brand: 'Café do Campo',
    unit: 'UN',
    costPrice: 12.50,
    markupPercent: 44,
    salePrice: 18.00,
    wholesalePrice: 15.90,
    wholesaleMinQty: 10,
    minStock: 20,
    currentStock: 145,
    ncm: '0901.21.00',
    cfop: '5.102',
    csosn: '102',
    icmsRate: 0,
    pisRate: 0,
    cofinsRate: 0,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod_02',
    companyId: 'comp_01',
    sku: 'BEB-REF-2L',
    barcode: '7891000200202',
    name: 'Refrigerante Cola Pet 2 Litros',
    category: 'Bebidas',
    brand: 'Glacial',
    unit: 'UN',
    costPrice: 5.80,
    markupPercent: 55,
    salePrice: 8.99,
    wholesalePrice: 7.80,
    wholesaleMinQty: 6,
    minStock: 30,
    currentStock: 92,
    ncm: '2202.10.00',
    cfop: '5.405',
    csosn: '500',
    icmsRate: 0,
    pisRate: 0,
    cofinsRate: 0,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod_03',
    companyId: 'comp_01',
    sku: 'LIM-DET-500',
    barcode: '7891000300303',
    name: 'Detergente Líquido Neutro 500ml',
    category: 'Limpeza',
    brand: 'BrilhoMax',
    unit: 'UN',
    costPrice: 1.65,
    markupPercent: 69.7,
    salePrice: 2.80,
    wholesalePrice: 2.30,
    wholesaleMinQty: 24,
    minStock: 50,
    currentStock: 310,
    ncm: '3402.20.00',
    cfop: '5.102',
    csosn: '102',
    icmsRate: 0,
    pisRate: 0,
    cofinsRate: 0,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod_04',
    companyId: 'comp_01',
    sku: 'FER-MAR-500',
    barcode: '7891000400404',
    name: 'Martelo Unha Cabo de Fibra 27mm',
    category: 'Ferramentas',
    brand: 'Fortools Pro',
    unit: 'UN',
    costPrice: 24.00,
    markupPercent: 62.5,
    salePrice: 39.00,
    wholesalePrice: 34.50,
    wholesaleMinQty: 5,
    minStock: 8,
    currentStock: 24,
    ncm: '8205.20.00',
    cfop: '5.102',
    csosn: '102',
    icmsRate: 12,
    pisRate: 0.65,
    cofinsRate: 3.0,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod_05',
    companyId: 'comp_01',
    sku: 'PAP-A4-500',
    barcode: '7891000500505',
    name: 'Papel Sulfite A4 75g Resma 500 Folhas',
    category: 'Papelaria',
    brand: 'Report Paper',
    unit: 'CX',
    costPrice: 21.00,
    markupPercent: 42.8,
    salePrice: 29.99,
    wholesalePrice: 26.50,
    wholesaleMinQty: 10,
    minStock: 15,
    currentStock: 68,
    ncm: '4802.56.10',
    cfop: '5.102',
    csosn: '102',
    icmsRate: 0,
    pisRate: 0,
    cofinsRate: 0,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod_06',
    companyId: 'comp_01',
    sku: 'ELE-CAB-USBC',
    barcode: '7891000600606',
    name: 'Cabo USB-C Trançado Ultra Rápido 65W 1.5m',
    category: 'Eletrônicos',
    brand: 'HyperLink',
    unit: 'UN',
    costPrice: 11.20,
    markupPercent: 123,
    salePrice: 25.00,
    wholesalePrice: 19.90,
    wholesaleMinQty: 10,
    minStock: 12,
    currentStock: 52,
    ncm: '8544.42.00',
    cfop: '5.102',
    csosn: '102',
    icmsRate: 12,
    pisRate: 0.65,
    cofinsRate: 3.0,
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod_07',
    companyId: 'comp_01',
    sku: 'VEST-CAM-POLO',
    barcode: '7891000700707',
    name: 'Camisa Polo Piquet Algodão Confort',
    category: 'Vestuário',
    brand: 'Nórdica Wear',
    unit: 'UN',
    costPrice: 32.00,
    markupPercent: 84.4,
    salePrice: 59.00,
    wholesalePrice: 48.00,
    wholesaleMinQty: 12,
    minStock: 10,
    currentStock: 40,
    ncm: '6105.10.00',
    cfop: '5.102',
    csosn: '102',
    icmsRate: 12,
    pisRate: 0.65,
    cofinsRate: 3.0,
    variants: [
      { id: 'v1', sku: 'POLO-AZ-M', barcode: '7891000700714', name: 'M / Azul Marinho', priceOffset: 0, stock: 15 },
      { id: 'v2', sku: 'POLO-AZ-G', barcode: '7891000700721', name: 'G / Azul Marinho', priceOffset: 0, stock: 12 },
      { id: 'v3', sku: 'POLO-PR-M', barcode: '7891000700738', name: 'M / Preto', priceOffset: 0, stock: 8 },
      { id: 'v4', sku: 'POLO-PR-GG', barcode: '7891000700745', name: 'GG / Preto', priceOffset: 5, stock: 5 },
    ],
    isActive: true,
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_CUSTOMERS: Customer[] = [
  {
    id: 'cust_01',
    companyId: 'comp_01',
    type: 'individual',
    name: 'Marcos Vinicius da Silva',
    cpfCnpj: '028.918.472-88',
    email: 'marcos.silva@gmail.com',
    phone: '(69) 99245-1100',
    address: 'Rua Dom Pedro II, 1420',
    city: 'Porto Velho',
    state: 'RO',
    zipCode: '76804-010',
    creditLimit: 2500,
    outstandingBalance: 180,
    totalPurchases: 3420.50,
    createdAt: '2026-01-15T10:00:00Z',
  },
  {
    id: 'cust_02',
    companyId: 'comp_01',
    type: 'corporate',
    name: 'Mercado Bom Preço Ltda',
    tradeName: 'Supermercado Bom Preço',
    cpfCnpj: '34.819.002/0001-99',
    email: 'financeiro@mercadobompreco.com.br',
    phone: '(69) 3229-9000',
    address: 'Av. Guaporé, 3320',
    city: 'Porto Velho',
    state: 'RO',
    zipCode: '76820-100',
    creditLimit: 15000,
    outstandingBalance: 1240,
    totalPurchases: 28940.00,
    createdAt: '2026-02-01T14:30:00Z',
  },
];

const DEFAULT_SUPPLIERS: Supplier[] = [
  {
    id: 'sup_01',
    companyId: 'comp_01',
    name: 'Atacadão de Bebidas e Alimentos Norte S.A.',
    tradeName: 'Atacado Norte',
    cnpj: '07.982.114/0001-30',
    ie: '00000001892837',
    email: 'pedidos@atacadonorte.com.br',
    phone: '(69) 3217-7700',
    contactPerson: 'Roberto Alves',
    city: 'Porto Velho',
    state: 'RO',
    createdAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'sup_02',
    companyId: 'comp_01',
    name: 'Distribuidora Central de Ferramentas e Ferragens',
    tradeName: 'Central Ferramentas',
    cnpj: '11.458.789/0001-65',
    ie: '00000004561234',
    email: 'vendas@centralferramentas.com.br',
    phone: '(11) 4004-9898',
    contactPerson: 'Silvia Ferreira',
    city: 'São Paulo',
    state: 'SP',
    createdAt: '2026-02-10T11:00:00Z',
  },
];

const DEFAULT_FINANCIAL: FinancialEntry[] = [
  {
    id: 'fin_rec_01',
    companyId: 'comp_01',
    branchId: 'branch_matriz',
    type: 'receivable',
    category: 'Vendas a Prazo',
    description: 'Venda a Prazo Pedido #1029 - Supermercado Bom Preço',
    entityName: 'Mercado Bom Preço Ltda',
    documentNumber: 'DUP-1029/1',
    amount: 1240.00,
    dueDate: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
    status: 'pending',
    paymentMethod: 'crediario',
    installmentNumber: 1,
    totalInstallments: 2,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'fin_pay_01',
    companyId: 'comp_01',
    branchId: 'branch_matriz',
    type: 'payable',
    category: 'Fornecedores Mercadorias',
    description: 'NF-e 8493 - Reposição Café e Bebidas - Atacado Norte',
    entityName: 'Atacadão de Bebidas e Alimentos Norte S.A.',
    documentNumber: 'NF-8493',
    amount: 2850.00,
    dueDate: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
    status: 'pending',
    paymentMethod: 'pix',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'fin_pay_02',
    companyId: 'comp_01',
    branchId: 'branch_matriz',
    type: 'payable',
    category: 'Despesas Fixas',
    description: 'Energia Elétrica Energisa - Filial Centro',
    entityName: 'Energisa Distribuidora',
    documentNumber: 'FAT-98212',
    amount: 642.80,
    dueDate: new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
    status: 'pending',
    paymentMethod: 'pix',
    createdAt: new Date().toISOString(),
  },
];

export const erpStorage = {
  /** Cache em memória — leituras síncronas para os componentes React existentes */
  _cache: {} as Record<string, unknown>,
  _ready: false,
  _readyPromise: null as Promise<void> | null,
  _persistQueue: Promise.resolve(),

  /** Aguarda hidratação do IndexedDB (chame no boot do App) */
  ready(): Promise<void> {
    if (this._ready) return Promise.resolve();
    if (this._readyPromise) return this._readyPromise;
    this._readyPromise = this._hydrate();
    return this._readyPromise;
  },

  async _hydrate(): Promise<void> {
    try {
      // 1) Migrar localStorage legado → IndexedDB (uma vez)
      await this._migrateLocalStorageIfNeeded();

      // 2) Carregar todas as chaves conhecidas do IDB para o cache
      for (const key of Object.values(STORAGE_KEYS)) {
        const val = await idbGet<unknown>(key);
        if (val !== undefined) {
          this._cache[key] = val;
        }
      }
    } catch (e) {
      console.warn('[erpStorage] IndexedDB indisponível, usando apenas memória:', e);
    }

    // 3) Seeds se ainda vazios
    this.initDefaults();
    this._ready = true;
  },

  async _migrateLocalStorageIfNeeded(): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    const flagKey = 'erp_migrated_to_idb_v1';
    if (localStorage.getItem(flagKey) === '1') return;

    const payload: Record<string, unknown> = {};
    let found = false;
    for (const key of Object.values(STORAGE_KEYS)) {
      const raw = localStorage.getItem(key);
      if (raw != null) {
        try {
          payload[key] = JSON.parse(raw);
          found = true;
        } catch {
          /* ignore bad json */
        }
      }
    }
    if (found) {
      await idbSetMany(payload);
      console.info('[erpStorage] Dados migrados de localStorage → IndexedDB');
    }
    localStorage.setItem(flagKey, '1');
  },

  get<T>(key: string, defaultValue: T): T {
    if (key in this._cache) {
      return this._cache[key] as T;
    }
    return defaultValue;
  },

  set<T>(key: string, value: T): void {
    this._cache[key] = value;
    // Write-through assíncrono (não bloqueia UI)
    this._persistQueue = this._persistQueue
      .then(() => idbSet(key, value))
      .catch((e) => console.error('[erpStorage] falha ao persistir', key, e));
  },

  /** Garante que escritas pendentes foram gravadas no IDB */
  async flush(): Promise<void> {
    await this._persistQueue;
  },

  // Init default storage (idempotente)
  initDefaults(): void {
    const ensure = <T,>(key: string, value: T) => {
      if (!(key in this._cache) || this._cache[key] === undefined || this._cache[key] === null) {
        this.set(key, value);
      }
    };

    ensure(STORAGE_KEYS.COMPANIES, [DEFAULT_COMPANY]);
    ensure(STORAGE_KEYS.BRANCHES, DEFAULT_BRANCHES);
    ensure(STORAGE_KEYS.WAREHOUSES, DEFAULT_WAREHOUSES);
    ensure(STORAGE_KEYS.USERS, DEFAULT_USERS);
    ensure(STORAGE_KEYS.CURRENT_USER, DEFAULT_USERS[0]);
    ensure(STORAGE_KEYS.CURRENT_BRANCH, DEFAULT_BRANCHES[0]);
    ensure(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
    ensure(STORAGE_KEYS.CUSTOMERS, DEFAULT_CUSTOMERS);
    ensure(STORAGE_KEYS.SUPPLIERS, DEFAULT_SUPPLIERS);
    ensure(STORAGE_KEYS.FINANCIAL, DEFAULT_FINANCIAL);
    ensure(STORAGE_KEYS.SALES, []);
    ensure(STORAGE_KEYS.STOCK_MOVEMENTS, []);

    if (!(STORAGE_KEYS.CASH_SESSIONS in this._cache)) {
      const initialSession: CashSession = {
        id: 'cs_001',
        companyId: 'comp_01',
        branchId: 'branch_matriz',
        terminalId: 'TERM-01',
        terminalName: 'Caixa Balcão 01',
        operatorId: 'usr_admin',
        operatorName: 'Neimar Gomes',
        openedAt: new Date().toISOString(),
        status: 'open',
        initialAmount: 200,
        cashSalesTotal: 0,
        pixSalesTotal: 0,
        cardSalesTotal: 0,
        creditSalesTotal: 0,
        supplyTotal: 0,
        bleedTotal: 0,
        expectedCashTotal: 200,
      };
      this.set(STORAGE_KEYS.CASH_SESSIONS, [initialSession]);
    }

    ensure(STORAGE_KEYS.CASH_MOVEMENTS, []);
    ensure(STORAGE_KEYS.OUTBOX, []);
    ensure(STORAGE_KEYS.SUPABASE_CONFIG, {
      projectUrl: '',
      publishableKey: '',
      isConnected: false,
    });
    if (!(STORAGE_KEYS.IS_NETWORK_ONLINE in this._cache)) {
      this.set(STORAGE_KEYS.IS_NETWORK_ONLINE, true);
    }
    ensure(STORAGE_KEYS.PERMISSION_MATRIX, DEFAULT_PERMISSION_MATRIX);
    ensure(STORAGE_KEYS.AUDIT_LOGS, []);
    ensure(STORAGE_KEYS.FISCAL_CONFIG, {
      taxRegime: 'simples_nacional',
      environment: 'homologacao',
      cscId: '1',
      cscToken: '',
      series: 1,
      nextNumber: 1,
      contingencyActive: false,
      sefazUf: 'RO',
      municipalityCode: '1100205',
    });
    ensure(STORAGE_KEYS.FISCAL_DOCS, []);
    ensure(STORAGE_KEYS.HELD_SALES, []);
  },

  isOnline(): boolean {
    return this.get<boolean>(STORAGE_KEYS.IS_NETWORK_ONLINE, true);
  },

  setOnlineStatus(online: boolean): void {
    this.set(STORAGE_KEYS.IS_NETWORK_ONLINE, online);
  },

  // Companies & Branches
  getCompanies(): Company[] {
    const list = this.get<Company[]>(STORAGE_KEYS.COMPANIES, [DEFAULT_COMPANY]);
    // Migra empresas antigas sem contrato
    let changed = false;
    const next = list.map((c) => {
      if (!c.contractEndDate) {
        changed = true;
        const end = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        return {
          ...c,
          contractStartDate: c.contractStartDate || new Date().toISOString().slice(0, 10),
          contractEndDate: end,
          contractStatus: c.contractStatus || 'active',
        };
      }
      return c;
    });
    if (changed) this.set(STORAGE_KEYS.COMPANIES, next);
    return next;
  },

  saveCompany(company: Company): void {
    const list = this.getCompanies();
    const idx = list.findIndex((c) => c.id === company.id);
    if (idx >= 0) list[idx] = company;
    else list.push(company);
    this.set(STORAGE_KEYS.COMPANIES, list);
  },

  getCompanyById(id: string): Company | undefined {
    return this.getCompanies().find((c) => c.id === id);
  },

  getWarehouses(): Warehouse[] {
    return this.get(STORAGE_KEYS.WAREHOUSES, DEFAULT_WAREHOUSES);
  },

  getBranches(): Branch[] {
    return this.get<Branch[]>(STORAGE_KEYS.BRANCHES, DEFAULT_BRANCHES);
  },

  saveBranches(branches: Branch[]): void {
    this.set(STORAGE_KEYS.BRANCHES, branches);
  },

  getCurrentBranch(): Branch {
    return this.get<Branch>(STORAGE_KEYS.CURRENT_BRANCH, DEFAULT_BRANCHES[0]);
  },

  setCurrentBranch(branch: Branch): void {
    this.set(STORAGE_KEYS.CURRENT_BRANCH, branch);
  },

  // Users & Roles
  getUsers(): UserProfile[] {
    const list = this.get<UserProfile[]>(STORAGE_KEYS.USERS, DEFAULT_USERS);
    const DEMO_EMAILS = new Set([
      'neimargomespvh@gmail.com',
      'carlos.gerente@empresa.com.br',
      'aline.caixa@empresa.com.br',
    ]);
    // Remove usuários de demonstração legados
    let next = list.filter((u) => !DEMO_EMAILS.has((u.email || '').toLowerCase()));
    // Garante exatamente um Master com senha comercial
    const masterIdx = next.findIndex(
      (u) =>
        (u.email || '').toLowerCase() === MASTER_EMAIL ||
        u.id === 'usr_master' ||
        u.role === 'owner'
    );
    if (masterIdx < 0) {
      next = [DEFAULT_USERS[0], ...next];
      this.set(STORAGE_KEYS.USERS, next);
    } else {
      const o = next[masterIdx];
      // NÃO sobrescreve pin — permite troca de senha
      let touched = false;
      if (o.email !== MASTER_EMAIL || o.id !== 'usr_master') {
        next[masterIdx] = {
          ...o,
          id: 'usr_master',
          email: MASTER_EMAIL,
          role: o.role === 'owner' ? 'owner' : o.role,
          isActive: true,
        };
        touched = true;
      }
      if (touched || next.length !== list.length) {
        this.set(STORAGE_KEYS.USERS, next);
      }
    }
    return next;
  },

  /**
   * Atualiza senha do usuário (PIN local). Limpa mustChangePassword.
   * Prefira passar hash (`h1:...`) via alreadyHashed=true (authService.hashPin).
   */
  setUserPin(userId: string, newPin: string, opts?: { alreadyHashed?: boolean }): void {
    const list = this.getUsers();
    const idx = list.findIndex((u) => u.id === userId);
    if (idx < 0) throw new Error('Usuário não encontrado');
    const hashed = Boolean(opts?.alreadyHashed) || newPin.startsWith('h1:');
    if (!newPin || (!hashed && newPin.length < 8)) {
      throw new Error('Senha deve ter no mínimo 8 caracteres');
    }
    if (hashed && newPin.length < 10) {
      throw new Error('Hash de senha inválido');
    }
    list[idx] = {
      ...list[idx],
      pin: newPin,
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    };
    this.set(STORAGE_KEYS.USERS, list);
  },

  /** Snapshot completo para backup (sem sessionStorage). */
  exportBackup(): {
    version: string;
    exportedAt: string;
    keys: Record<string, unknown>;
  } {
    const keys: Record<string, unknown> = {};
    for (const key of Object.values(STORAGE_KEYS)) {
      if (key in this._cache) keys[key] = this._cache[key];
      else keys[key] = this.get(key, null);
    }
    return {
      version: '1.8.2',
      exportedAt: new Date().toISOString(),
      keys,
    };
  },

  /** Restaura backup. Substitui dados locais. */
  async importBackup(payload: {
    version?: string;
    keys: Record<string, unknown>;
  }): Promise<void> {
    if (!payload || typeof payload !== 'object' || !payload.keys) {
      throw new Error('Arquivo de backup inválido');
    }
    const allowed = new Set(Object.values(STORAGE_KEYS));
    for (const [key, value] of Object.entries(payload.keys)) {
      if (!allowed.has(key as (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS])) continue;
      this.set(key, value);
    }
    await this.ready();
  },

  isOnboardingDone(): boolean {
    try {
      return localStorage.getItem('erp_onboarding_v1') === '1';
    } catch {
      return false;
    }
  },

  setOnboardingDone(): void {
    try {
      localStorage.setItem('erp_onboarding_v1', '1');
    } catch {
      /* ignore */
    }
  },

  /** Sequência de venda por terminal */
  nextSaleSequence(terminalId: string): number {
    const key = 'erp_sale_seq_' + terminalId;
    const cur = this.get<number>(key, 0);
    const next = cur + 1;
    this.set(key, next);
    return next;
  },

  getCurrentUser(): UserProfile {
    return this.get<UserProfile>(STORAGE_KEYS.CURRENT_USER, DEFAULT_USERS[0]);
  },

  setCurrentUser(user: UserProfile): void {
    this.set(STORAGE_KEYS.CURRENT_USER, user);
  },

  saveUser(user: UserProfile): void {
    const list = this.getUsers();
    const idx = list.findIndex((u) => u.id === user.id);
    const now = new Date().toISOString();
    const next: UserProfile = {
      ...user,
      email: user.email.trim().toLowerCase(),
      isActive: user.isActive !== false,
      updatedAt: now,
      createdAt: user.createdAt || now,
    };
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...next };
    } else {
      list.push(next);
    }
    this.set(STORAGE_KEYS.USERS, list);
    // Se for o usuário logado, atualiza sessão local
    const current = this.getCurrentUser();
    if (current.id === next.id) {
      this.setCurrentUser({ ...current, ...next });
    }
  },

  deleteUser(userId: string): boolean {
    const list = this.getUsers();
    const target = list.find((u) => u.id === userId);
    if (!target) return false;
    if (target.role === 'owner') return false; // nunca apaga owner
    const next = list.filter((u) => u.id !== userId);
    this.set(STORAGE_KEYS.USERS, next);
    return true;
  },

  getUserByEmail(email: string): UserProfile | undefined {
    return this.getUsers().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  },

  getPermissionMatrix(): PermissionMatrix {
    return this.get<PermissionMatrix>(STORAGE_KEYS.PERMISSION_MATRIX, DEFAULT_PERMISSION_MATRIX);
  },

  savePermissionMatrix(matrix: PermissionMatrix): void {
    // Owner sempre full access
    const next: PermissionMatrix = { ...matrix };
    next.owner = { ...DEFAULT_PERMISSION_MATRIX.owner };
    this.set(STORAGE_KEYS.PERMISSION_MATRIX, next);
  },

  resetPermissionMatrix(): void {
    this.set(STORAGE_KEYS.PERMISSION_MATRIX, DEFAULT_PERMISSION_MATRIX);
  },

  setRolePermissions(role: Role, perms: PermissionMatrix[Role]): void {
    if (role === 'owner') return;
    const matrix = this.getPermissionMatrix();
    matrix[role] = { ...perms };
    this.savePermissionMatrix(matrix);
  },

  // —— Auditoria ——
  getAuditLogs(): AuditLogEntry[] {
    return this.get<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, []);
  },

  /** Append log (mantém no máximo 5000 eventos, mais recentes primeiro) */
  appendAuditLog(entry: AuditLogEntry): void {
    const MAX = 5000;
    const list = this.getAuditLogs();
    list.unshift(entry);
    if (list.length > MAX) {
      list.length = MAX;
    }
    this.set(STORAGE_KEYS.AUDIT_LOGS, list);
  },

  clearAuditLogs(): void {
    this.set(STORAGE_KEYS.AUDIT_LOGS, []);
  },

  /** Filtro simples em memória */
  queryAuditLogs(filters: {
    category?: string;
    severity?: string;
    userId?: string;
    search?: string;
    from?: string;
    to?: string;
    limit?: number;
  } = {}): AuditLogEntry[] {
    let list = this.getAuditLogs();
    if (filters.category) list = list.filter((e) => e.category === filters.category);
    if (filters.severity) list = list.filter((e) => e.severity === filters.severity);
    if (filters.userId) list = list.filter((e) => e.userId === filters.userId);
    if (filters.from) list = list.filter((e) => e.createdAt >= filters.from!);
    if (filters.to) list = list.filter((e) => e.createdAt <= filters.to!);
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(
        (e) =>
          e.summary.toLowerCase().includes(q) ||
          e.action.toLowerCase().includes(q) ||
          (e.userName || '').toLowerCase().includes(q) ||
          (e.entityId || '').toLowerCase().includes(q)
      );
    }
    if (filters.limit && filters.limit > 0) list = list.slice(0, filters.limit);
    return list;
  },

  // Products
  getProducts(): Product[] {
    return this.get<Product[]>(STORAGE_KEYS.PRODUCTS, DEFAULT_PRODUCTS);
  },

  saveProduct(product: Product): void {
    const list = this.getProducts();
    const idx = list.findIndex(p => p.id === product.id);
    if (idx >= 0) {
      list[idx] = product;
    } else {
      list.push(product);
    }
    this.set(STORAGE_KEYS.PRODUCTS, list);
  },

  updateProductStock(productId: string, quantityDelta: number): Product | null {
    const list = this.getProducts();
    const idx = list.findIndex(p => p.id === productId);
    if (idx >= 0) {
      list[idx].currentStock += quantityDelta;
      list[idx].updatedAt = new Date().toISOString();
      this.set(STORAGE_KEYS.PRODUCTS, list);
      void import('./auditLogger').then(({ audit }) => {
        const p = list[idx];
        if (p) audit.stockAdjusted(p.id, p.name, quantityDelta);
      });
      return list[idx];
    }
    return null;
  },

  // Stock Movements (Immutable Ledger)
  getStockMovements(): StockMovement[] {
    return this.get<StockMovement[]>(STORAGE_KEYS.STOCK_MOVEMENTS, []);
  },

  addStockMovement(mov: Omit<StockMovement, 'id' | 'createdAt'>): StockMovement {
    const list = this.getStockMovements();
    const newMovement: StockMovement = {
      ...mov,
      id: 'mov_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      createdAt: new Date().toISOString(),
    };
    list.unshift(newMovement);
    this.set(STORAGE_KEYS.STOCK_MOVEMENTS, list);

    // Update actual product stock
    this.updateProductStock(mov.productId, mov.quantityDelta);

    return newMovement;
  },

  // Customers & Suppliers
  getCustomers(): Customer[] {
    return this.get<Customer[]>(STORAGE_KEYS.CUSTOMERS, DEFAULT_CUSTOMERS);
  },

  saveCustomer(customer: Customer): void {
    const list = this.getCustomers();
    const idx = list.findIndex(c => c.id === customer.id);
    if (idx >= 0) {
      list[idx] = customer;
    } else {
      list.push(customer);
    }
    this.set(STORAGE_KEYS.CUSTOMERS, list);
  },

  getSuppliers(): Supplier[] {
    return this.get<Supplier[]>(STORAGE_KEYS.SUPPLIERS, DEFAULT_SUPPLIERS);
  },

  saveSupplier(supplier: Supplier): void {
    const list = this.getSuppliers();
    const idx = list.findIndex(s => s.id === supplier.id);
    if (idx >= 0) {
      list[idx] = supplier;
    } else {
      list.push(supplier);
    }
    this.set(STORAGE_KEYS.SUPPLIERS, list);
  },

  // Cash Sessions & Register Movements
  getCashSessions(): CashSession[] {
    return this.get<CashSession[]>(STORAGE_KEYS.CASH_SESSIONS, []);
  },

  getActiveCashSession(): CashSession | null {
    const sessions = this.getCashSessions();
    const currentBranch = this.getCurrentBranch();
    return sessions.find(s => s.status === 'open' && s.branchId === currentBranch.id) || null;
  },

  saveCashSession(session: CashSession): void {
    const list = this.getCashSessions();
    const idx = list.findIndex(s => s.id === session.id);
    if (idx >= 0) {
      list[idx] = session;
    } else {
      list.push(session);
    }
    this.set(STORAGE_KEYS.CASH_SESSIONS, list);
  },

  getCashMovements(sessionId?: string): CashMovement[] {
    const list = this.get<CashMovement[]>(STORAGE_KEYS.CASH_MOVEMENTS, []);
    if (sessionId) {
      return list.filter(m => m.sessionId === sessionId);
    }
    return list;
  },

  addCashMovement(movement: Omit<CashMovement, 'id' | 'createdAt'>): CashMovement {
    const list = this.get<CashMovement[]>(STORAGE_KEYS.CASH_MOVEMENTS, []);
    const newMov: CashMovement = {
      ...movement,
      id: 'cm_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      createdAt: new Date().toISOString(),
    };
    list.unshift(newMov);
    this.set(STORAGE_KEYS.CASH_MOVEMENTS, list);

    // Update session expected cash
    const activeSession = this.getActiveCashSession();
    if (activeSession && activeSession.id === movement.sessionId) {
      if (movement.type === 'supply') {
        activeSession.supplyTotal += movement.amount;
        activeSession.expectedCashTotal += movement.amount;
      } else if (movement.type === 'bleed') {
        activeSession.bleedTotal += movement.amount;
        activeSession.expectedCashTotal -= movement.amount;
      }
      this.saveCashSession(activeSession);
    }

    return newMov;
  },

  // Sales
  getSales(): Sale[] {
    return this.get<Sale[]>(STORAGE_KEYS.SALES, []);
  },

  saveSale(sale: Sale): void {
    const list = this.getSales();
    const idx = list.findIndex(s => s.id === sale.id);
    const isNew = idx < 0;
    if (idx >= 0) {
      list[idx] = sale;
    } else {
      list.unshift(sale);
    }
    this.set(STORAGE_KEYS.SALES, list);
    if (isNew) {
      // dynamic import evita dependência circular com auditLogger
      void import('./auditLogger').then(({ audit }) => {
        audit.saleCreated(
          sale.id,
          Number((sale as any).total ?? (sale as any).grandTotal ?? 0),
          Boolean((sale as any).isOffline)
        );
      });
    }
  },

  // Financial Entries
  getFinancialEntries(): FinancialEntry[] {
    return this.get<FinancialEntry[]>(STORAGE_KEYS.FINANCIAL, DEFAULT_FINANCIAL);
  },

  saveFinancialEntry(entry: FinancialEntry): void {
    const list = this.getFinancialEntries();
    const idx = list.findIndex(e => e.id === entry.id);
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }
    this.set(STORAGE_KEYS.FINANCIAL, list);
  },

  // Outbox Queue
  getOutbox(): OutboxEvent[] {
    return this.get<OutboxEvent[]>(STORAGE_KEYS.OUTBOX, []);
  },

  addOutboxEvent(event: Omit<OutboxEvent, 'id' | 'createdAt' | 'status' | 'retryCount'>): OutboxEvent {
    const list = this.getOutbox();
    const newEvent: OutboxEvent = {
      ...event,
      id: 'out_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      status: 'pending',
      retryCount: 0,
      createdAt: new Date().toISOString(),
    };
    list.unshift(newEvent);
    this.set(STORAGE_KEYS.OUTBOX, list);
    return newEvent;
  },

  updateOutboxEvent(id: string, updates: Partial<OutboxEvent>): void {
    const list = this.getOutbox();
    const idx = list.findIndex(e => e.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updates };
      this.set(STORAGE_KEYS.OUTBOX, list);
    }
  },

  clearSyncedOutbox(): void {
    const list = this.getOutbox().filter(e => e.status !== 'synced');
    this.set(STORAGE_KEYS.OUTBOX, list);
  },

  // Supabase Config
  getSupabaseConfig(): SupabaseConfig {
    // Sem valores fake: config vem de .env.local (Vite) ou do usuário no Centro de Sync
    return this.get<SupabaseConfig>(STORAGE_KEYS.SUPABASE_CONFIG, {
      projectUrl: '',
      publishableKey: '',
      isConnected: false,
    });
  },


  // Fiscal NFC-e
  getFiscalConfig(): Record<string, unknown> {
    return this.get(STORAGE_KEYS.FISCAL_CONFIG, {
      taxRegime: 'simples_nacional',
      environment: 'homologacao',
      cscId: '1',
      cscToken: '',
      series: 1,
      nextNumber: 1,
      contingencyActive: false,
      contingencyJustification: '',
      sefazUf: 'RO',
      municipalityCode: '1100205',
    });
  },

  saveFiscalConfig(cfg: Record<string, unknown>): void {
    this.set(STORAGE_KEYS.FISCAL_CONFIG, cfg);
  },

  getFiscalDocs(): Array<Record<string, unknown>> {
    return this.get(STORAGE_KEYS.FISCAL_DOCS, []);
  },

  appendFiscalDoc(doc: Record<string, unknown>): void {
    const list = this.getFiscalDocs();
    list.unshift(doc);
    this.set(STORAGE_KEYS.FISCAL_DOCS, list.slice(0, 500));
  },

  saveFiscalDocs(list: Array<Record<string, unknown>>): void {
    this.set(STORAGE_KEYS.FISCAL_DOCS, list.slice(0, 500));
  },

  getOnlineStatus(): boolean {
    return this.get<boolean>(STORAGE_KEYS.IS_NETWORK_ONLINE, true);
  },

  // PDV — vendas em espera
  getHeldSales(): Array<Record<string, unknown>> {
    return this.get(STORAGE_KEYS.HELD_SALES, []);
  },

  saveHeldSales(list: Array<Record<string, unknown>>): void {
    this.set(STORAGE_KEYS.HELD_SALES, list);
  },

  saveSupabaseConfig(config: SupabaseConfig): void {
    this.set(STORAGE_KEYS.SUPABASE_CONFIG, config);
  },
};
