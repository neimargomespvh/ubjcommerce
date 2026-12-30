-- ==============================================================================
-- Migration 003 — Papéis e permissões (aplicativo)
-- ==============================================================================
-- As permissões detalhadas (matriz por função) são gerenciadas no app
-- (IndexedDB: erp_permission_matrix) para permitir configuração offline pelo admin.
--
-- A coluna public.profiles.role continua sendo a fonte de verdade do "nível"
-- no backend. Valores aceitos:
--   owner | admin | manager | cashier | salesperson | stockist | financial
--
-- Opcional: constraint de domínio
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_role_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check
      CHECK (role IN ('owner','admin','manager','cashier','salesperson','stockist','financial'));
  END IF;
END $$;

-- Índice para listagem por empresa
CREATE INDEX IF NOT EXISTS idx_profiles_company_role
  ON public.profiles (company_id, role)
  WHERE is_active = true;
