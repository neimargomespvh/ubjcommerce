import React, { useMemo, useState } from 'react';
import { KeyRound, Copy, Check, Download, Sparkles } from 'lucide-react';
import type { UserProfile } from '../../types/erp';
import {
  generateProductKey,
  type LicensePlanCode,
} from '../../services/licenseService';
import { erpStorage } from '../../services/storage';
import { logAudit } from '../../services/auditLogger';

interface Props {
  currentUser: UserProfile;
}

type Issued = {
  key: string;
  plan: LicensePlanCode;
  cnpj: string;
  customerName: string;
  createdAt: string;
};

const PLANS: { code: LicensePlanCode; label: string; hint: string }[] = [
  { code: '1M', label: '1 mês', hint: '30 dias' },
  { code: '3M', label: '3 meses', hint: '90 dias' },
  { code: '1Y', label: '1 ano', hint: '365 dias' },
  { code: '2Y', label: '2 anos', hint: '730 dias' },
  { code: 'LIFETIME', label: 'Vitalício', hint: 'até 2099' },
];

function onlyDigits(s: string) {
  return s.replace(/\D/g, '');
}

function formatCnpj(raw: string) {
  const d = onlyDigits(raw).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

const HISTORY_KEY = 'erp_issued_license_keys_v1';

function loadHistory(): Issued[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as Issued[];
    return Array.isArray(list) ? list.slice(0, 50) : [];
  } catch {
    return [];
  }
}

function saveHistory(list: Issued[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 50)));
}

export const LicenseKeyIssuerPanel: React.FC<Props> = ({ currentUser }) => {
  const company = erpStorage.getCompanies()[0];
  const [cnpj, setCnpj] = useState(company?.cnpj || '');
  const [customerName, setCustomerName] = useState('');
  const [plan, setPlan] = useState<LicensePlanCode>('1Y');
  const [anchor, setAnchor] = useState(() => new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<Issued[]>(() => loadHistory());
  const [busy, setBusy] = useState(false);

  const canIssue = currentUser.role === 'owner' || currentUser.role === 'admin';

  const planMeta = useMemo(() => PLANS.find((p) => p.code === plan), [plan]);

  const issue = async () => {
    setError(null);
    setCopied(false);
    if (!canIssue) {
      setError('Apenas Master/Admin emite chaves.');
      return;
    }
    if (onlyDigits(cnpj).length !== 14) {
      setError('CNPJ do cliente deve ter 14 dígitos.');
      return;
    }
    setBusy(true);
    try {
      const key = await generateProductKey(cnpj, plan, anchor);
      setLastKey(key);
      const entry: Issued = {
        key,
        plan,
        cnpj: formatCnpj(cnpj),
        customerName: customerName.trim() || '—',
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...history].slice(0, 50);
      setHistory(next);
      saveHistory(next);
      logAudit({
        category: 'settings',
        action: 'license.key_issued',
        summary: `Chave ${plan} emitida para CNPJ ${formatCnpj(cnpj)} (${entry.customerName})`,
        severity: 'info',
        entityType: 'company',
        entityId: company?.id,
        metadata: { plan, cnpj: onlyDigits(cnpj), customerName: entry.customerName },
        actor: currentUser,
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Não foi possível copiar — selecione a chave manualmente.');
    }
  };

  const exportCsv = () => {
    const rows = [
      ['created_at', 'customer', 'cnpj', 'plan', 'key'].join(','),
      ...history.map((h) =>
        [h.createdAt, JSON.stringify(h.customerName), h.cnpj, h.plan, h.key].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ubj-chaves-emitidas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canIssue) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
        Emissão de chaves restrita ao Master/Admin.
      </div>
    );
  }

  return (
    <div
      data-testid="license-key-issuer"
      className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-4"
    >
      <div className="flex items-start gap-2">
        <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </span>
        <div>
          <h3 className="text-sm font-bold text-slate-900">Emissão de chaves (revenda)</h3>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Gere chaves vinculadas ao CNPJ do cliente. A ativação ocorre no ERP do cliente
            (tela de bloqueio ou Empresas & Contrato). Histórico fica só neste navegador.
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block text-xs text-slate-600 sm:col-span-2">
          Cliente (nome / fantasia)
          <input
            data-testid="issuer-customer-name"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Loja Exemplo Ltda"
          />
        </label>
        <label className="block text-xs text-slate-600">
          CNPJ do cliente *
          <input
            data-testid="issuer-cnpj"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
            value={cnpj}
            onChange={(e) => setCnpj(formatCnpj(e.target.value))}
            placeholder="00.000.000/0000-00"
          />
        </label>
        <label className="block text-xs text-slate-600">
          Plano
          <select
            data-testid="issuer-plan"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            value={plan}
            onChange={(e) => setPlan(e.target.value as LicensePlanCode)}
          >
            {PLANS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label} ({p.hint})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-slate-600 sm:col-span-2">
          Data âncora (início da vigência)
          <input
            data-testid="issuer-anchor"
            type="date"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            value={anchor}
            onChange={(e) => setAnchor(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="text-xs text-rose-600" data-testid="issuer-error" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="issuer-generate"
          disabled={busy}
          onClick={() => void issue()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-50"
        >
          <KeyRound className="w-4 h-4" />
          {busy ? 'Gerando…' : `Gerar chave ${planMeta?.label || plan}`}
        </button>
        {history.length > 0 && (
          <button
            type="button"
            data-testid="issuer-export-csv"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm"
          >
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
        )}
      </div>

      {lastKey && (
        <div
          data-testid="issuer-last-key"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 space-y-2"
        >
          <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wide">
            Chave gerada — envie ao cliente
          </p>
          <code className="block text-xs sm:text-sm font-mono text-slate-900 break-all select-all">
            {lastKey}
          </code>
          <button
            type="button"
            data-testid="issuer-copy"
            onClick={() => void copy(lastKey)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-900"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copiado!' : 'Copiar chave'}
          </button>
        </div>
      )}

      {history.length > 0 && (
        <div className="pt-2">
          <p className="text-[11px] font-semibold text-slate-500 uppercase mb-2">
            Últimas emissões neste dispositivo
          </p>
          <div className="max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white text-[11px]">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-500 sticky top-0">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Quando</th>
                  <th className="px-2 py-1.5 font-medium">Cliente</th>
                  <th className="px-2 py-1.5 font-medium">Plano</th>
                  <th className="px-2 py-1.5 font-medium">Chave</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 15).map((h) => (
                  <tr key={h.key + h.createdAt} className="border-t border-slate-100">
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-500">
                      {h.createdAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-2 py-1.5 truncate max-w-[8rem]">{h.customerName}</td>
                    <td className="px-2 py-1.5 font-mono">{h.plan}</td>
                    <td className="px-2 py-1.5 font-mono truncate max-w-[12rem]" title={h.key}>
                      {h.key}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
