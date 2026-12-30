-- Auditoria no cloud (opcional; app grava localmente em IndexedDB)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category VARCHAR(40) NOT NULL,
  action VARCHAR(80) NOT NULL,
  severity VARCHAR(20) DEFAULT 'info',
  summary TEXT NOT NULL,
  entity_type VARCHAR(40),
  entity_id TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  source VARCHAR(30) DEFAULT 'ui',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_company_created
  ON public.audit_logs (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category
  ON public.audit_logs (company_id, category, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_audit_logs_company ON public.audit_logs;
CREATE POLICY rls_audit_logs_company ON public.audit_logs
  FOR ALL
  USING (company_id = public.current_user_company_id())
  WITH CHECK (company_id = public.current_user_company_id());
