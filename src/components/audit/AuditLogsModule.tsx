import React, { useMemo, useState } from 'react';
import type { AuditCategory, AuditLogEntry, AuditSeverity, UserProfile } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { audit } from '../../services/auditLogger';
import { can } from '../../services/permissions';
import { AuditDashboard } from './AuditDashboard';
import {
  ScrollText,
  Search,
  Download,
  Trash2,
  Filter,
  AlertTriangle,
  Info,
  ShieldAlert,
  RefreshCw,
  LayoutDashboard,
  List,
} from 'lucide-react';

interface Props {
  currentUser: UserProfile;
}

const CATEGORIES: { id: AuditCategory | ''; label: string }[] = [
  { id: '', label: 'Todas categorias' },
  { id: 'auth', label: 'Autenticação' },
  { id: 'user', label: 'Usuários' },
  { id: 'permission', label: 'Permissões' },
  { id: 'sale', label: 'Vendas' },
  { id: 'cash', label: 'Caixa' },
  { id: 'stock', label: 'Estoque' },
  { id: 'product', label: 'Produtos' },
  { id: 'customer', label: 'Clientes' },
  { id: 'financial', label: 'Financeiro' },
  { id: 'sync', label: 'Sincronização' },
  { id: 'settings', label: 'Configurações' },
  { id: 'system', label: 'Sistema' },
];

const SEVERITIES: { id: AuditSeverity | ''; label: string }[] = [
  { id: '', label: 'Todas severidades' },
  { id: 'info', label: 'Info' },
  { id: 'warning', label: 'Alerta' },
  { id: 'critical', label: 'Crítico' },
];

function severityIcon(s: AuditSeverity) {
  if (s === 'critical') return <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />;
  if (s === 'warning') return <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />;
  return <Info className="w-3.5 h-3.5 text-sky-600" />;
}

function severityClass(s: AuditSeverity) {
  if (s === 'critical') return 'bg-rose-50 text-rose-800 border-rose-200';
  if (s === 'warning') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-sky-50 text-sky-800 border-sky-200';
}

function toCsv(rows: AuditLogEntry[]): string {
  const headers = [
    'createdAt',
    'severity',
    'category',
    'action',
    'summary',
    'userName',
    'userEmail',
    'branchName',
    'entityType',
    'entityId',
    'source',
  ];
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v);
    if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.join(';')];
  for (const r of rows) {
    lines.push(headers.map((h) => escape((r as Record<string, unknown>)[h])).join(';'));
  }
  return lines.join('\n');
}

type ViewMode = 'dashboard' | 'events';

export const AuditLogsModule: React.FC<Props> = ({ currentUser }) => {
  const matrix = erpStorage.getPermissionMatrix();
  const canExport = can(currentUser, 'audit.export', matrix);
  const canClear = can(currentUser, 'permissions.manage', matrix) || currentUser.role === 'owner';

  const [view, setView] = useState<ViewMode>('dashboard');
  const [category, setCategory] = useState<AuditCategory | ''>('');
  const [severity, setSeverity] = useState<AuditSeverity | ''>('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const [tick, setTick] = useState(0);

  const allLogs = useMemo(() => {
    void tick;
    return erpStorage.getAuditLogs();
  }, [tick]);

  const filtered = useMemo(() => {
    return erpStorage.queryAuditLogs({
      category: category || undefined,
      severity: severity || undefined,
      search: search || undefined,
      from: from ? new Date(from).toISOString() : undefined,
      to: to ? new Date(to + 'T23:59:59').toISOString() : undefined,
      limit: 2000,
    });
  }, [category, severity, search, from, to, tick]);

  // Dashboard uses broader set (respect date range if set, else all)
  const dashboardLogs = useMemo(() => {
    if (!from && !to && !category && !severity && !search) return allLogs;
    return filtered;
  }, [allLogs, filtered, from, to, category, severity, search]);

  const handleExport = () => {
    if (!canExport) return;
    const csv = toCsv(filtered);
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    audit.logsExported(filtered.length);
    setTick((t) => t + 1);
  };

  const handleClear = () => {
    if (!canClear) return;
    if (!window.confirm('Limpar todos os logs de auditoria? Esta ação é registrada.')) return;
    audit.logsCleared();
    const last = erpStorage.getAuditLogs()[0];
    erpStorage.clearAuditLogs();
    if (last) erpStorage.appendAuditLog(last);
    setTick((t) => t + 1);
    setSelected(null);
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-indigo-600" />
            Auditoria — Dashboard e Logs
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Visão executiva de segurança e trilha detalhada de eventos do ERP.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md ${
                view === 'dashboard' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setView('events')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md ${
                view === 'events' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Eventos
            </button>
          </div>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Atualizar
          </button>
          {canExport && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-500"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
          {canClear && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar
            </button>
          )}
        </div>
      </div>

      {/* Filters (shared) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 shadow-sm flex flex-wrap gap-2 items-end">
        <div className="flex items-center gap-1 text-slate-400 px-1">
          <Filter className="w-3.5 h-3.5" />
        </div>
        <label className="text-[11px] text-slate-500">
          Categoria
          <select
            className="block mt-0.5 px-2 py-1.5 border border-slate-200 rounded-lg text-xs min-w-[140px]"
            value={category}
            onChange={(e) => setCategory(e.target.value as AuditCategory | '')}
          >
            {CATEGORIES.map((c) => (
              <option key={c.id || 'all'} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[11px] text-slate-500">
          Severidade
          <select
            className="block mt-0.5 px-2 py-1.5 border border-slate-200 rounded-lg text-xs min-w-[120px]"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as AuditSeverity | '')}
          >
            {SEVERITIES.map((s) => (
              <option key={s.id || 'all'} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[11px] text-slate-500">
          De
          <input
            type="date"
            className="block mt-0.5 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="text-[11px] text-slate-500">
          Até
          <input
            type="date"
            className="block mt-0.5 px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label className="text-[11px] text-slate-500 flex-1 min-w-[180px]">
          Busca
          <div className="relative mt-0.5">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="w-full pl-7 pr-2 py-1.5 border border-slate-200 rounded-lg text-xs"
              placeholder="ação, usuário, entidade…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </label>
        {(category || severity || search || from || to) && (
          <button
            type="button"
            onClick={() => {
              setCategory('');
              setSeverity('');
              setSearch('');
              setFrom('');
              setTo('');
            }}
            className="text-xs text-indigo-600 hover:underline px-2 py-1.5"
          >
            Limpar filtros
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {view === 'dashboard' ? (
          <AuditDashboard
            logs={dashboardLogs}
            onFilterCategory={(c) => {
              setCategory(c);
              setView('events');
            }}
            onFilterSeverity={(s) => {
              setSeverity(s);
              setView('events');
            }}
            onShowCritical={() => setView('events')}
          />
        ) : (
          <div className="flex gap-4 min-h-[420px] h-full">
            <div className="flex-1 bg-white border border-slate-200 rounded-xl shadow-sm overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Quando</th>
                    <th className="px-3 py-2.5 font-semibold">Nível</th>
                    <th className="px-3 py-2.5 font-semibold">Categoria</th>
                    <th className="px-3 py-2.5 font-semibold">Resumo</th>
                    <th className="px-3 py-2.5 font-semibold">Usuário</th>
                    <th className="px-3 py-2.5 font-semibold">Filial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-10 text-center text-slate-400">
                        Nenhum evento encontrado. Faça login, vendas ou alterações para gerar trilha.
                      </td>
                    </tr>
                  )}
                  {filtered.map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => setSelected(e)}
                      className={`cursor-pointer hover:bg-slate-50 ${
                        selected?.id === e.id ? 'bg-indigo-50/60' : ''
                      }`}
                    >
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600 tabular-nums">
                        {new Date(e.createdAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${severityClass(
                            e.severity
                          )}`}
                        >
                          {severityIcon(e.severity)}
                          {e.severity}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{e.category}</td>
                      <td className="px-3 py-2 text-slate-900 font-medium max-w-xs truncate">
                        {e.summary}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{e.userName || '—'}</td>
                      <td className="px-3 py-2 text-slate-500">{e.branchName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected && (
              <div className="w-80 shrink-0 bg-white border border-slate-200 rounded-xl shadow-sm p-4 overflow-auto">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Detalhe do evento</h3>
                <dl className="space-y-2 text-xs">
                  <div>
                    <dt className="text-slate-400">ID</dt>
                    <dd className="font-mono text-slate-700 break-all">{selected.id}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Ação</dt>
                    <dd className="font-mono text-slate-800">{selected.action}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Resumo</dt>
                    <dd className="text-slate-800">{selected.summary}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Origem</dt>
                    <dd>{selected.source || '—'}</dd>
                  </div>
                  {selected.entityType && (
                    <div>
                      <dt className="text-slate-400">Entidade</dt>
                      <dd>
                        {selected.entityType} / {selected.entityId}
                      </dd>
                    </div>
                  )}
                  {selected.metadata && (
                    <div>
                      <dt className="text-slate-400 mb-1">Metadata</dt>
                      <dd>
                        <pre className="bg-slate-900 text-emerald-400 rounded-lg p-2 text-[10px] overflow-auto max-h-48">
                          {JSON.stringify(selected.metadata, null, 2)}
                        </pre>
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
