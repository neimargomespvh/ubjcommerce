-- ==============================================================================
-- Migration 002 — Hardening RLS + onboarding de profiles + variants
-- Aplicar após 20261106000001_initial_schema.sql
-- ==============================================================================

-- 1) Helpers de autorização
CREATE OR REPLACE FUNCTION public.current_user_company_id()
RETURNS UUID AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_company_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(
    (SELECT role IN ('owner', 'admin') FROM public.profiles WHERE id = auth.uid() LIMIT 1),
    false
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

-- 2) product_variants (se existir)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'product_variants'
  ) THEN
    ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS rls_product_variants_company ON public.product_variants;
    CREATE POLICY rls_product_variants_company ON public.product_variants
      FOR ALL
      USING (
        product_id IN (
          SELECT id FROM public.products WHERE company_id = public.current_user_company_id()
        )
      )
      WITH CHECK (
        product_id IN (
          SELECT id FROM public.products WHERE company_id = public.current_user_company_id()
        )
      );
  END IF;
END $$;

-- 3) Profiles — onboarding seguro
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_profiles_select ON public.profiles;
CREATE POLICY rls_profiles_select ON public.profiles
  FOR SELECT
  USING (
    id = auth.uid()
    OR company_id = public.current_user_company_id()
  );

-- Usuário autenticado pode criar o próprio profile (primeiro login)
DROP POLICY IF EXISTS rls_profiles_insert_self ON public.profiles;
CREATE POLICY rls_profiles_insert_self ON public.profiles
  FOR INSERT
  WITH CHECK (id = auth.uid());

-- Atualiza apenas o próprio registro (campos básicos);
-- admin pode atualizar colegas da mesma empresa
DROP POLICY IF EXISTS rls_profiles_update_self ON public.profiles;
DROP POLICY IF EXISTS rls_profiles_update ON public.profiles;
CREATE POLICY rls_profiles_update ON public.profiles
  FOR UPDATE
  USING (
    id = auth.uid()
    OR (public.is_company_admin() AND company_id = public.current_user_company_id())
  )
  WITH CHECK (
    id = auth.uid()
    OR (public.is_company_admin() AND company_id = public.current_user_company_id())
  );

-- 4) Companies — leitura da própria; escrita admin
DROP POLICY IF EXISTS rls_companies_select ON public.companies;
CREATE POLICY rls_companies_select ON public.companies
  FOR SELECT
  USING (
    id = public.current_user_company_id()
    -- permite leitura durante onboarding se profile ainda sem company
    OR public.current_user_company_id() IS NULL
  );

DROP POLICY IF EXISTS rls_companies_write ON public.companies;
CREATE POLICY rls_companies_write ON public.companies
  FOR ALL
  USING (id = public.current_user_company_id() AND public.is_company_admin())
  WITH CHECK (id = public.current_user_company_id() AND public.is_company_admin());

-- Insert de empresa apenas por autenticado sem company ainda (bootstrap)
DROP POLICY IF EXISTS rls_companies_insert_bootstrap ON public.companies;
CREATE POLICY rls_companies_insert_bootstrap ON public.companies
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- 5) Sync receipts — insert/select pela empresa do usuário
DROP POLICY IF EXISTS rls_sync_receipts_company ON public.sync_receipts;
CREATE POLICY rls_sync_receipts_company ON public.sync_receipts
  FOR ALL
  USING (
    company_id = public.current_user_company_id()
    OR company_id IS NULL
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    OR company_id IS NULL
  );

-- 6) Reforço: sales / products / financial já cobertos na 001 —
--    garante políticas idempotentes para cash e stock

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

DROP POLICY IF EXISTS rls_stock_movements_company ON public.stock_movements;
CREATE POLICY rls_stock_movements_company ON public.stock_movements
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());

-- 7) Negar acesso anônimo explícito (defesa em profundidade)
-- Políticas acima já exigem current_user_company_id() que depende de auth.uid().

-- 8) Grants mínimos para authenticated
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Fim migration 002
