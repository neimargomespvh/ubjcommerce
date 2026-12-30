import React, { useMemo } from 'react';
import type { AuditCategory, AuditLogEntry, AuditSeverity } from '../../types/erp';
import {
  Activity,
  AlertTriangle,
  ShieldAlert,
  LogIn,
  Users,
  ShoppingCart,
  RefreshCcw,
  TrendingUp,
} from 'lucide-react';

interface Props {
  logs: AuditLogEntry[];
  onFilterCategory?: (category: AuditCategory) => void;
  onFilterSeverity?: (severity: AuditSeverity) => void;
  onShowCritical?: () => void;
}

const CAT_LABELS: Record<string, string> = {
  auth: 'Auth',
  user: 'Usuários',
  permission: 'Permissões',
  sale: 'Vendas',
  cash: 'Caixa',
  stock: 'Estoque',
  product: 'Produtos',
  customer: 'Clientes',
  financial: 'Financeiro',
  sync: 'Sync',
  settings: 'Config',
  system: 'Sistema',
};

const CAT_COLORS = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-rose-500',
  'bg-violet-500',
  'bg-teal-500',
  'bg-orange-500',
  'bg-pink-500',
  'bg-cyan-500',
  'bg-lime-500',
  'bg-fuchsia-500',
];

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function lastNDays(n: number): string[] {
  const days: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

export const AuditDashboard: React.FC<Props> = ({
  logs,
  onFilterCategory,
  onFilterSeverity,
  onShowCritical,
}) => {
  const days = useMemo(() => lastNDays(7), []);

  const metrics = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const byDay: Record<string, number> = {};
    days.forEach((d) => {
      byDay[d] = 0;
    });

    const byCategory: Record<string, number> = {};
    const bySeverity: Record<AuditSeverity, number> = { info: 0, warning: 0, critical: 0 };
    const byUser: Record<string, { name: string; count: number }> = {};
    let loginOk = 0;
    let loginFail = 0;
    let sales = 0;
    let syncFails = 0;

    for (const e of logs) {
      const dk = dayKey(e.createdAt);
      if (dk in byDay) byDay[dk] += 1;

      byCategory[e.category] = (byCategory[e.category] || 0) + 1;
      bySeverity[e.severity] = (bySeverity[e.severity] || 0) + 1;

      if (e.userName) {
        const key = e.userId || e.userName;
        if (!byUser[key]) byUser[key] = { name: e.userName, count: 0 };
        byUser[key].count += 1;
      }

      if (e.action === 'login.success') loginOk += 1;
      if (e.action === 'login.failed') loginFail += 1;
      if (e.category === 'sale') sales += 1;
      if (e.action === 'sync.batch' && e.severity === 'warning') syncFails += 1;
    }

    const dayCounts = days.map((d) => byDay[d] || 0);
    const maxDay = Math.max(1, ...dayCounts);

    const catEntries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
    const maxCat = Math.max(1, ...catEntries.map(([, n]) => n));

    const topUsers = Object.values(byUser)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const criticalRecent = logs
      .filter((e) => e.severity === 'critical' || e.severity === 'warning')
      .slice(0, 8);

    const todayCount = logs.filter((e) => dayKey(e.createdAt) === today).length;

    return {
      total: logs.length,
      todayCount,
      bySeverity,
      dayCounts,
      maxDay,
      catEntries,
      maxCat,
      topUsers,
      criticalRecent,
      loginOk,
      loginFail,
      sales,
      syncFails,
    };
  }, [logs, days]);

  const sevTotal =
    metrics.bySeverity.info + metrics.bySeverity.warning + metrics.bySeverity.critical || 1;

  return (
    <div className="space-y-4">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi
          icon={<Activity className="w-4 h-4 text-indigo-600" />}
          label="Eventos (filtro)"
          value={metrics.total}
          hint="No conjunto atual"
        />
        <Kpi
          icon={<TrendingUp className="w-4 h-4 text-emerald-600" />}
          label="Hoje"
          value={metrics.todayCount}
          hint="Desde 00:00"
        />
        <Kpi
          icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
          label="Alertas"
          value={metrics.bySeverity.warning}
          hint="Severidade warning"
          onClick={() => onFilterSeverity?.('warning')}
        />
        <Kpi
          icon={<ShieldAlert className="w-4 h-4 text-rose-600" />}
          label="Críticos"
          value={metrics.bySeverity.critical}
          hint="Requer atenção"
          onClick={() => {
            onFilterSeverity?.('critical');
            onShowCritical?.();
          }}
        />
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat
          icon={<LogIn className="w-3.5 h-3.5" />}
          label="Logins OK"
          value={metrics.loginOk}
          color="text-emerald-700 bg-emerald-50"
        />
        <MiniStat
          icon={<LogIn className="w-3.5 h-3.5" />}
          label="Logins falhos"
          value={metrics.loginFail}
          color="text-rose-700 bg-rose-50"
        />
        <MiniStat
          icon={<ShoppingCart className="w-3.5 h-3.5" />}
          label="Vendas auditadas"
          value={metrics.sales}
          color="text-indigo-700 bg-indigo-50"
        />
        <MiniStat
          icon={<RefreshCcw className="w-3.5 h-3.5" />}
          label="Sync com falha"
          value={metrics.syncFails}
          color="text-amber-700 bg-amber-50"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* 7-day activity */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
            Atividade — últimos 7 dias
          </h3>
          <div className="flex items-end gap-2 h-36">
            {days.map((d, i) => {
              const count = metrics.dayCounts[i];
              const h = Math.round((count / metrics.maxDay) * 100);
              const label = d.slice(5).replace('-', '/');
              return (
                <div key={d} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] tabular-nums text-slate-500 font-medium">
                    {count || ''}
                  </span>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className="w-full rounded-t-md bg-gradient-to-t from-indigo-600 to-indigo-400 min-h-[4px] transition-all"
                      style={{ height: `${Math.max(h, count > 0 ? 8 : 4)}%` }}
                      title={`${d}: ${count} evento(s)`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400">{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Severity donut-like */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
            Por severidade
          </h3>
          <div className="space-y-3">
            {(
              [
                ['info', 'Info', 'bg-sky-500', metrics.bySeverity.info],
                ['warning', 'Alerta', 'bg-amber-500', metrics.bySeverity.warning],
                ['critical', 'Crítico', 'bg-rose-500', metrics.bySeverity.critical],
              ] as const
            ).map(([key, label, color, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => onFilterSeverity?.(key)}
                className="w-full text-left"
              >
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="font-medium text-slate-700">{label}</span>
                  <span className="tabular-nums text-slate-500">
                    {count} ({Math.round((count / sevTotal) * 100)}%)
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${color} rounded-full`}
                    style={{ width: `${(count / sevTotal) * 100}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* By category */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
            Por categoria
          </h3>
          {metrics.catEntries.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">Sem dados ainda</p>
          ) : (
            <div className="space-y-2">
              {metrics.catEntries.map(([cat, count], idx) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onFilterCategory?.(cat as AuditCategory)}
                  className="w-full flex items-center gap-2 group"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${CAT_COLORS[idx % CAT_COLORS.length]}`}
                  />
                  <span className="text-xs text-slate-700 w-20 shrink-0 text-left font-medium">
                    {CAT_LABELS[cat] || cat}
                  </span>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${CAT_COLORS[idx % CAT_COLORS.length]} opacity-80 group-hover:opacity-100`}
                      style={{ width: `${(count / metrics.maxCat) * 100}%` }}
                    />
                  </div>
                  <span className="text-[11px] tabular-nums text-slate-500 w-8 text-right">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Top users + alerts feed */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Operadores mais ativos
            </h3>
            {metrics.topUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Sem atividade atribuída</p>
            ) : (
              <ul className="space-y-2">
                {metrics.topUsers.map((u, i) => (
                  <li key={u.name + i} className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 truncate">{u.name}</span>
                    <span className="tabular-nums text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      {u.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
              Alertas e críticos recentes
            </h3>
            {metrics.criticalRecent.length === 0 ? (
              <p className="text-xs text-emerald-600 py-4 text-center">Nenhum alerta recente</p>
            ) : (
              <ul className="space-y-2 max-h-48 overflow-y-auto">
                {metrics.criticalRecent.map((e) => (
                  <li
                    key={e.id}
                    className={`text-[11px] px-2 py-1.5 rounded-lg border ${
                      e.severity === 'critical'
                        ? 'bg-rose-50 border-rose-100 text-rose-900'
                        : 'bg-amber-50 border-amber-100 text-amber-900'
                    }`}
                  >
                    <div className="font-semibold truncate">{e.summary}</div>
                    <div className="opacity-70 mt-0.5">
                      {new Date(e.createdAt).toLocaleString('pt-BR')}
                      {e.userName ? ` · ${e.userName}` : ''}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

function Kpi({
  icon,
  label,
  value,
  hint,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
  onClick?: () => void;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm text-left ${
        onClick ? 'hover:border-indigo-300 hover:shadow transition cursor-pointer' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
          {label}
        </span>
        {icon}
      </div>
      <div className="text-2xl font-bold text-slate-900 tabular-nums">{value}</div>
      <div className="text-[10px] text-slate-400 mt-0.5">{hint}</div>
    </Comp>
  );
}

function MiniStat({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className={`rounded-xl px-3 py-2.5 flex items-center gap-2 ${color}`}>
      {icon}
      <div>
        <div className="text-[10px] font-medium opacity-80">{label}</div>
        <div className="text-sm font-bold tabular-nums">{value}</div>
      </div>
    </div>
  );
}
