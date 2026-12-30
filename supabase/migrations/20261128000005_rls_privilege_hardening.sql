-- Hardening: impede auto-escalada de role/company_id e fecha buracos de multi-tenant
-- Aplicar no SQL Editor do Supabase após as migrations anteriores.

-- 1) profiles: usuário comum NÃO pode alterar o próprio role nem company_id
DROP POLICY IF EXISTS rls_profiles_update ON public.profiles;
DROP POLICY IF EXISTS rls_profiles_update_self ON public.profiles;

CREATE POLICY rls_profiles_update_self_safe ON public.profiles
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT role FROM public.profiles p WHERE p.id = auth.uid())
    AND company_id IS NOT DISTINCT FROM (SELECT company_id FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY rls_profiles_update_admin ON public.profiles
  FOR UPDATE
  USING (
    public.is_company_admin()
    AND company_id = public.current_user_company_id()
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    -- admin não promove a owner via client (só service role / SQL)
    AND role <> 'owner'
  );

-- 2) insert profile: role mínimo cashier, company obrigatória se já existir vínculo
DROP POLICY IF EXISTS rls_profiles_insert_self ON public.profiles;
CREATE POLICY rls_profiles_insert_self ON public.profiles
  FOR INSERT
  WITH CHECK (
    id = auth.uid()
    AND role IN ('cashier', 'salesperson', 'stockist')
  );

-- 3) companies: sem leitura global quando company_id é null
DROP POLICY IF EXISTS rls_companies_select ON public.companies;
CREATE POLICY rls_companies_select ON public.companies
  FOR SELECT
  USING (id = public.current_user_company_id());

DROP POLICY IF EXISTS rls_companies_insert ON public.companies;
CREATE POLICY rls_companies_insert ON public.companies
  FOR INSERT
  WITH CHECK (public.is_company_admin());

-- 4) Revoga ALL genérico se existir; mantém apenas o necessário
-- (Ajuste conforme grants da migration 002)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO authenticated;
-- deletes sensíveis só via admin (opcional — políticas WITH CHECK ainda aplicam)
GRANT DELETE ON public.outbox_events TO authenticated;

COMMENT ON POLICY rls_profiles_update_self_safe ON public.profiles IS
  'Usuário não pode mudar role nem company_id';
