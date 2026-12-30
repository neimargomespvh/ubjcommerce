-- ==============================================================================
-- PLANO COMPLETO: ERP Comercial Multiloja - Migração Inicial 001
-- Repositório: github.com/neimargomespvh/comercio
-- Banco: Supabase PostgreSQL com RLS (Row Level Security) e Isolamento Multiempresa
-- ==============================================================================

-- 1. Habilitar extensões necessárias
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. DOMÍNIO ORGANIZAÇÃO
CREATE TABLE IF NOT EXISTS public.companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    trade_name TEXT,
    cnpj VARCHAR(18) NOT NULL UNIQUE,
    state_registration VARCHAR(20),
    tax_regime VARCHAR(30) DEFAULT 'simples_nacional',
    address JSONB DEFAULT '{}'::jsonb,
    phone VARCHAR(20),
    email VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.branches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    code VARCHAR(20) NOT NULL,
    name TEXT NOT NULL,
    is_main BOOLEAN DEFAULT false,
    cnpj VARCHAR(18) NOT NULL,
    city VARCHAR(100),
    state VARCHAR(2),
    address TEXT,
    phone VARCHAR(20),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(company_id, code)
);

CREATE TABLE IF NOT EXISTS public.warehouses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    code VARCHAR(20) NOT NULL,
    name TEXT NOT NULL,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    role VARCHAR(30) DEFAULT 'cashier', -- owner, admin, manager, cashier, salesperson, stockist
    pin_hash VARCHAR(100),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. DOMÍNIO CATÁLOGO & PRODUTOS
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    sku VARCHAR(50) NOT NULL,
    barcode VARCHAR(50) NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    category VARCHAR(60) NOT NULL DEFAULT 'Geral',
    brand VARCHAR(60),
    unit VARCHAR(10) DEFAULT 'UN',
    cost_price NUMERIC(15, 4) NOT NULL DEFAULT 0,
    markup_percent NUMERIC(8, 2) DEFAULT 0,
    sale_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    wholesale_price NUMERIC(15, 2),
    wholesale_min_qty NUMERIC(10, 2) DEFAULT 0,
    min_stock NUMERIC(12, 3) DEFAULT 0,
    ncm VARCHAR(10) DEFAULT '0000.00.00',
    cfop VARCHAR(10) DEFAULT '5.102',
    csosn VARCHAR(10) DEFAULT '102',
    icms_rate NUMERIC(5, 2) DEFAULT 0,
    pis_rate NUMERIC(5, 2) DEFAULT 0,
    cofins_rate NUMERIC(5, 2) DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(company_id, sku)
);

CREATE TABLE IF NOT EXISTS public.product_variants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    sku VARCHAR(50) NOT NULL,
    barcode VARCHAR(50),
    name TEXT NOT NULL,
    price_offset NUMERIC(15, 2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. DOMÍNIO ESTOQUE (RAZÃO IMUTÁVEL DE MOVIMENTOS)
CREATE TABLE IF NOT EXISTS public.stock_balances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
    reserved_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(warehouse_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    movement_type VARCHAR(30) NOT NULL, -- sale, purchase, adjustment, transfer_in, transfer_out, loss
    quantity_delta NUMERIC(12, 3) NOT NULL,
    previous_stock NUMERIC(12, 3) NOT NULL,
    new_stock NUMERIC(12, 3) NOT NULL,
    unit_cost NUMERIC(15, 4) NOT NULL,
    total_cost NUMERIC(15, 2) NOT NULL,
    reference_id UUID,
    note TEXT,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. DOMÍNIO CLIENTES & FORNECEDORES
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    type VARCHAR(10) DEFAULT 'individual', -- individual, corporate
    name TEXT NOT NULL,
    trade_name TEXT,
    cpf_cnpj VARCHAR(20) NOT NULL,
    email VARCHAR(100),
    phone VARCHAR(20),
    address JSONB DEFAULT '{}'::jsonb,
    credit_limit NUMERIC(15, 2) DEFAULT 0,
    outstanding_balance NUMERIC(15, 2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.suppliers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    trade_name TEXT,
    cnpj VARCHAR(20) NOT NULL,
    ie VARCHAR(20),
    email VARCHAR(100),
    phone VARCHAR(20),
    contact_person VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. DOMÍNIO CAIXA & PDV
CREATE TABLE IF NOT EXISTS public.cash_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    terminal_id VARCHAR(30) NOT NULL,
    terminal_name VARCHAR(50) NOT NULL,
    operator_id UUID REFERENCES public.profiles(id),
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    status VARCHAR(20) DEFAULT 'open', -- open, closed
    initial_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    cash_sales_total NUMERIC(15, 2) DEFAULT 0,
    pix_sales_total NUMERIC(15, 2) DEFAULT 0,
    card_sales_total NUMERIC(15, 2) DEFAULT 0,
    credit_sales_total NUMERIC(15, 2) DEFAULT 0,
    supply_total NUMERIC(15, 2) DEFAULT 0,
    bleed_total NUMERIC(15, 2) DEFAULT 0,
    expected_cash_total NUMERIC(15, 2) DEFAULT 0,
    declared_cash_total NUMERIC(15, 2),
    difference NUMERIC(15, 2),
    notes TEXT
);

CREATE TABLE IF NOT EXISTS public.cash_movements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES public.cash_sessions(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL, -- supply, bleed, closing
    amount NUMERIC(15, 2) NOT NULL,
    reason TEXT NOT NULL,
    payment_method VARCHAR(30) DEFAULT 'dinheiro',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. DOMÍNIO VENDAS & PAGAMENTOS (IDEMPOTÊNCIA & OUTBOX)
CREATE TABLE IF NOT EXISTS public.sales (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    warehouse_id UUID REFERENCES public.warehouses(id),
    cash_session_id UUID REFERENCES public.cash_sessions(id),
    code VARCHAR(30) NOT NULL,
    type VARCHAR(20) DEFAULT 'sale', -- sale, quote, order
    status VARCHAR(20) DEFAULT 'completed', -- completed, quote, canceled, returned
    subtotal NUMERIC(15, 2) NOT NULL,
    discount_total NUMERIC(15, 2) DEFAULT 0,
    total NUMERIC(15, 2) NOT NULL,
    total_cost NUMERIC(15, 2) DEFAULT 0,
    gross_margin NUMERIC(15, 2) DEFAULT 0,
    customer_id UUID REFERENCES public.customers(id),
    customer_info JSONB,
    seller_id UUID REFERENCES public.profiles(id),
    seller_name VARCHAR(100),
    terminal_id VARCHAR(30) NOT NULL,
    is_offline BOOLEAN DEFAULT false,
    idempotency_key VARCHAR(100) NOT NULL UNIQUE,
    fiscal_key VARCHAR(44),
    fiscal_status VARCHAR(30) DEFAULT 'pendente',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    synced_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sale_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id),
    sku VARCHAR(50) NOT NULL,
    name TEXT NOT NULL,
    unit VARCHAR(10) DEFAULT 'UN',
    quantity NUMERIC(12, 3) NOT NULL,
    unit_price NUMERIC(15, 2) NOT NULL,
    discount NUMERIC(15, 2) DEFAULT 0,
    subtotal NUMERIC(15, 2) NOT NULL,
    cost_price NUMERIC(15, 4) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.sale_payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
    method VARCHAR(30) NOT NULL, -- dinheiro, pix, debito, credito, crediario
    amount NUMERIC(15, 2) NOT NULL,
    installments INT DEFAULT 1,
    paid_amount NUMERIC(15, 2),
    change_amount NUMERIC(15, 2) DEFAULT 0,
    card_brand VARCHAR(30),
    pix_tx_id VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. DOMÍNIO FINANCEIRO
CREATE TABLE IF NOT EXISTS public.financial_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL, -- payable, receivable
    category VARCHAR(60) NOT NULL,
    description TEXT NOT NULL,
    entity_name VARCHAR(120),
    document_number VARCHAR(50),
    amount NUMERIC(15, 2) NOT NULL,
    due_date DATE NOT NULL,
    paid_date DATE,
    status VARCHAR(20) DEFAULT 'pending', -- pending, paid, overdue, canceled
    payment_method VARCHAR(30),
    installment_number INT DEFAULT 1,
    total_installments INT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. AUDITORIA & REGISTRO DE SINCRONIZAÇÃO OUTBOX
CREATE TABLE IF NOT EXISTS public.sync_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    terminal_id VARCHAR(30) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL UNIQUE,
    entity_type VARCHAR(40) NOT NULL,
    entity_uuid UUID NOT NULL,
    received_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. POLÍTICAS DE ROW LEVEL SECURITY (RLS) MULTIEMPRESA
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_entries ENABLE ROW LEVEL SECURITY;

-- Helper function to check user's company
CREATE OR REPLACE FUNCTION public.current_user_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- RLS Policy: Users can only select and mutate records belonging to their company
CREATE POLICY rls_products_company ON public.products
    FOR ALL
    USING (company_id = public.current_user_company_id())
    WITH CHECK (company_id = public.current_user_company_id());

CREATE POLICY rls_sales_company ON public.sales
    FOR ALL
    USING (company_id = public.current_user_company_id())
    WITH CHECK (company_id = public.current_user_company_id());

CREATE POLICY rls_financial_company ON public.financial_entries
    FOR ALL
    USING (company_id = public.current_user_company_id())
    WITH CHECK (company_id = public.current_user_company_id());

-- ==============================================================================
-- 11. RLS COMPLETO (todas as tabelas de domínio)
-- Políticas idempotentes: drop + create
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_receipts ENABLE ROW LEVEL SECURITY;

-- Helper: role do usuário autenticado
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Companies: leitura da própria empresa; escrita só owner/admin
DROP POLICY IF EXISTS rls_companies_select ON public.companies;
CREATE POLICY rls_companies_select ON public.companies
  FOR SELECT USING (id = public.current_user_company_id());

DROP POLICY IF EXISTS rls_companies_write ON public.companies;
CREATE POLICY rls_companies_write ON public.companies
  FOR ALL
  USING (id = public.current_user_company_id() AND public.current_user_role() IN ('owner', 'admin'))
  WITH CHECK (id = public.current_user_company_id() AND public.current_user_role() IN ('owner', 'admin'));

-- Branches
DROP POLICY IF EXISTS rls_branches_company ON public.branches;
CREATE POLICY rls_branches_company ON public.branches
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Warehouses
DROP POLICY IF EXISTS rls_warehouses_company ON public.warehouses;
CREATE POLICY rls_warehouses_company ON public.warehouses
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Profiles: usuário vê colegas da mesma empresa; edita o próprio perfil
DROP POLICY IF EXISTS rls_profiles_select ON public.profiles;
CREATE POLICY rls_profiles_select ON public.profiles
  FOR SELECT USING (company_id = public.current_user_company_id() OR id = auth.uid());

DROP POLICY IF EXISTS rls_profiles_update_self ON public.profiles;
CREATE POLICY rls_profiles_update_self ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Products (já existia — recria de forma idempotente)
DROP POLICY IF EXISTS rls_products_company ON public.products;
CREATE POLICY rls_products_company ON public.products
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Stock
DROP POLICY IF EXISTS rls_stock_movements_company ON public.stock_movements;
CREATE POLICY rls_stock_movements_company ON public.stock_movements
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

DROP POLICY IF EXISTS rls_stock_balances_company ON public.stock_balances;
CREATE POLICY rls_stock_balances_company ON public.stock_balances
  FOR ALL
  USING (
    warehouse_id IN (
      SELECT id FROM public.warehouses WHERE company_id = public.current_user_company_id()
    )
  )
  WITH CHECK (
    warehouse_id IN (
      SELECT id FROM public.warehouses WHERE company_id = public.current_user_company_id()
    )
  );

-- Customers & Suppliers
DROP POLICY IF EXISTS rls_customers_company ON public.customers;
CREATE POLICY rls_customers_company ON public.customers
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

DROP POLICY IF EXISTS rls_suppliers_company ON public.suppliers;
CREATE POLICY rls_suppliers_company ON public.suppliers
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Sales + items + payments
DROP POLICY IF EXISTS rls_sales_company ON public.sales;
CREATE POLICY rls_sales_company ON public.sales
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

DROP POLICY IF EXISTS rls_sale_items_company ON public.sale_items;
CREATE POLICY rls_sale_items_company ON public.sale_items
  FOR ALL
  USING (
    sale_id IN (SELECT id FROM public.sales WHERE company_id = public.current_user_company_id())
  )
  WITH CHECK (
    sale_id IN (SELECT id FROM public.sales WHERE company_id = public.current_user_company_id())
  );

DROP POLICY IF EXISTS rls_sale_payments_company ON public.sale_payments;
CREATE POLICY rls_sale_payments_company ON public.sale_payments
  FOR ALL
  USING (
    sale_id IN (SELECT id FROM public.sales WHERE company_id = public.current_user_company_id())
  )
  WITH CHECK (
    sale_id IN (SELECT id FROM public.sales WHERE company_id = public.current_user_company_id())
  );

-- Cash
DROP POLICY IF EXISTS rls_cash_sessions_company ON public.cash_sessions;
CREATE POLICY rls_cash_sessions_company ON public.cash_sessions
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

DROP POLICY IF EXISTS rls_cash_movements_company ON public.cash_movements;
CREATE POLICY rls_cash_movements_company ON public.cash_movements
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Financial
DROP POLICY IF EXISTS rls_financial_company ON public.financial_entries;
CREATE POLICY rls_financial_company ON public.financial_entries
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Sync receipts
DROP POLICY IF EXISTS rls_sync_receipts_company ON public.sync_receipts;
CREATE POLICY rls_sync_receipts_company ON public.sync_receipts
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- Índices úteis para performance de sync e PDV
CREATE INDEX IF NOT EXISTS idx_sales_company_created ON public.sales (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_idempotency ON public.sales (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_products_company_barcode ON public.products (company_id, barcode);
CREATE INDEX IF NOT EXISTS idx_products_company_sku ON public.products (company_id, sku);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_outbox_receipts_key ON public.sync_receipts (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_financial_due ON public.financial_entries (company_id, due_date, status);

-- Fim da migration 001
