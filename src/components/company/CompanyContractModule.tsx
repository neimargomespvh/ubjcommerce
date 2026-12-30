import React, { useMemo, useState } from 'react';
import type { Company, UserProfile } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { validate, CompanyRules } from '../../utils/validation';
import { applyMask, unmask } from '../../utils/masks';
import {
  formatBr,
  getLicenseStatus,
  renewContract,
  suspendContract,
  daysUntil,
} from '../../services/licenseService';
import { Building2, Calendar, Save, ShieldAlert, Unlock } from 'lucide-react';
import { LicenseActivationPanel } from './LicenseActivationPanel';
import { LicenseKeyIssuerPanel } from './LicenseKeyIssuerPanel';

interface Props {
  currentUser: UserProfile;
  onChanged?: () => void;
}

export const CompanyContractModule: React.FC<Props> = ({ currentUser, onChanged }) => {
  const isMaster = currentUser.role === 'owner';
  const canEdit = isMaster || currentUser.role === 'admin';
  const [companies, setCompanies] = useState<Company[]>(() => erpStorage.getCompanies());
  const [selectedId, setSelectedId] = useState(companies[0]?.id || '');
  const company = useMemo(
    () => companies.find((c) => c.id === selectedId) || companies[0],
    [companies, selectedId]
  );
  const [form, setForm] = useState<Company | null>(company || null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (company) setForm({ ...company });
  }, [company?.id]);

  const license = company ? getLicenseStatus(company) : null;

  const reload = () => {
    const list = erpStorage.getCompanies();
    setCompanies(list);
    onChanged?.();
  };

  const handleSave = () => {
    if (!form || !canEdit) return;
    setError(null);
    const check = validate(CompanyRules, {
      name: form.name,
      cnpj: unmask('cnpj', form.cnpj || ''),
      contractEndDate: form.contractEndDate,
    } as unknown as Record<string, unknown>);
    if (!check.ok) {
      setError(check.message || 'Campos obrigatórios inválidos.');
      return;
    }
    if (form.contractEndDate) {
      const days = daysUntil(form.contractEndDate);
      form.contractStatus = days <= 0 ? 'expired' : 'active';
    }
    erpStorage.saveCompany({ ...form, cnpj: unmask('cnpj', form.cnpj || '') });
    setFeedback('Empresa e contrato salvos.');
    reload();
  };

  const handleRenew = (months: number) => {
    if (!company || !isMaster) return;
    const base = new Date();
    if (company.contractEndDate) {
      const [y, m, d] = company.contractEndDate.split('-').map(Number);
      const end = new Date(y, m - 1, d);
      if (end > base) base.setTime(end.getTime());
    }
    base.setMonth(base.getMonth() + months);
    const iso = base.toISOString().slice(0, 10);
    try {
      renewContract(company.id, iso, currentUser, form?.contractNotes);
      setFeedback(`Contrato renovado até ${formatBr(iso)}.`);
      reload();
      const updated = erpStorage.getCompanyById(company.id);
      if (updated) setForm(updated);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleSuspend = () => {
    if (!company || !isMaster) return;
    if (!window.confirm('Suspender o acesso desta empresa?')) return;
    try {
      suspendContract(company.id, currentUser, 'Suspensão manual pelo Master');
      setFeedback('Contrato suspenso.');
      reload();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!form) {
    return <div className="p-6 text-slate-500">Nenhuma empresa cadastrada.</div>;
  }

  return (
    <div className="p-6 max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-orange-500" />
          Empresas &amp; Contrato de uso
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Defina a data de vencimento do software. Aviso 3 dias antes; bloqueio no dia do vencimento.
        </p>
      </div>

      {license && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            license.level === 'blocked'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : license.level === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {license.message}
        </div>
      )}

      {companies.length > 1 && (
        <label className="block text-sm">
          <span className="text-slate-600">Empresa</span>
          <select
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="text-slate-600">Razão social</span>
            <input
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.name}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">Nome fantasia</span>
            <input
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.tradeName}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">CNPJ</span>
            <input
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.cnpj}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...form, cnpj: applyMask('cnpj', e.target.value) })}
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">E-mail</span>
            <input
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.email}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
        </div>

        <div className="border-t border-slate-100 pt-4 grid sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="text-slate-600 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Início do contrato
            </span>
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.contractStartDate || ''}
              disabled={!isMaster}
              onChange={(e) => setForm({ ...form, contractStartDate: e.target.value })}
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Vencimento do contrato
            </span>
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={form.contractEndDate || ''}
              disabled={!isMaster}
              onChange={(e) => setForm({ ...form, contractEndDate: e.target.value })}
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="text-slate-600">Observações / plano</span>
            <textarea
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              rows={2}
              value={form.contractNotes || ''}
              disabled={!isMaster}
              onChange={(e) => setForm({ ...form, contractNotes: e.target.value })}
            />
          </label>
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}
        {feedback && <p className="text-sm text-emerald-600">{feedback}</p>}

        <div className="flex flex-wrap gap-2 pt-2">
          {canEdit && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
            >
              <Save className="w-4 h-4" /> Salvar
            </button>
          )}
          {isMaster && (
            <>
              <button
                type="button"
                onClick={() => handleRenew(1)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold"
              >
                <Unlock className="w-4 h-4" /> +1 mês
              </button>
              <button
                type="button"
                onClick={() => handleRenew(12)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold"
              >
                <Unlock className="w-4 h-4" /> +12 meses
              </button>
              <button
                type="button"
                onClick={handleSuspend}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-sm font-semibold"
              >
                <ShieldAlert className="w-4 h-4" /> Suspender
              </button>
            </>
          )}
        </div>
        {!isMaster && (
          <p className="text-xs text-slate-500">
            Somente o Master pode alterar datas de vencimento e liberar acesso após bloqueio.
          </p>
        )}
        {isMaster && (
          <div className="mt-6">
            <LicenseKeyIssuerPanel currentUser={currentUser} />
          </div>
        )}
        {canEdit && company && (
          <div className="mt-6">
            <LicenseActivationPanel
              companyId={company.id}
              currentUser={currentUser}
              allowGenerateDemo={import.meta.env.DEV}
              onActivated={() => {
                reload();
                onChanged?.();
                setFeedback('Licença ativada pela chave de produto.');
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
