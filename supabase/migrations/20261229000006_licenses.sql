-- =============================================================================
-- Licenças comerciais (validação server-side)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.company_licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id text NOT NULL,
  company_key text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'warning', 'expired', 'suspended')),
  contract_start date,
  contract_end date,
  plan_code text DEFAULT 'standard',
  max_branches int DEFAULT 5,
  max_terminals int DEFAULT 10,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_company_licenses_key ON public.company_licenses (company_key);
CREATE INDEX IF NOT EXISTS idx_company_licenses_end ON public.company_licenses (contract_end);

ALTER TABLE public.company_licenses ENABLE ROW LEVEL SECURITY;

-- Leitura autenticada (app consulta status); escrita só service_role / master via Edge
DROP POLICY IF EXISTS company_licenses_select_auth ON public.company_licenses;
CREATE POLICY company_licenses_select_auth
  ON public.company_licenses FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE public.company_licenses IS
  'Licenças comerciais UbjCommerce. Escrita preferencial via service_role / painel admin.';
