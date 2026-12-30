import React from 'react';
import { Sale, Product, CashSession, Branch, OutboxEvent } from '../../types/erp';
import { NavTab } from '../layout/Sidebar';
import { 
  TrendingUp, 
  ShoppingCart, 
  Package, 
  AlertTriangle, 
  WifiOff, 
  Clock, 
  ArrowUpRight, 
  DollarSign, 
  CheckCircle2, 
  Coins,
  ChevronRight,
  Store
} from 'lucide-react';

interface ExecutiveDashboardProps {
  branch: Branch;
  sales: Sale[];
  products: Product[];
  activeSession: CashSession | null;
  outbox: OutboxEvent[];
  isOnline: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenCashModal: () => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  branch,
  sales,
  products,
  activeSession,
  outbox,
  isOnline,
  onNavigate,
  onOpenCashModal,
}) => {
  // Today's metrics
  const todayStr = new Date().toISOString().split('T')[0];
  const todaySales = sales.filter(s => s.createdAt.startsWith(todayStr) && s.status === 'completed');

  const todayRevenue = todaySales.reduce((acc, s) => acc + s.total, 0);
  const todayCost = todaySales.reduce((acc, s) => acc + s.totalCost, 0);
  const todayProfit = todayRevenue - todayCost;
  const todayMargin = todayRevenue > 0 ? (todayProfit / todayRevenue) * 100 : 0;

  const lowStockProducts = products.filter(p => p.currentStock <= p.minStock);
  const pendingSync = outbox.filter(e => e.status === 'pending' || e.status === 'failed');

  // Breakdown by payment method today
  const paymentBreakdown: Record<string, number> = {};
  todaySales.forEach(s => {
    s.payments.forEach(p => {
      paymentBreakdown[p.method] = (paymentBreakdown[p.method] || 0) + p.amount;
    });
  });

  return (
    <div className="flex-1 flex flex-col p-6 overflow-y-auto bg-slate-50 space-y-6">
      {/* Top Banner & Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold text-slate-900 tracking-tight">Painel Executivo</span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800">
              {branch.name}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Resumo em tempo real da operação comercial, PDV de balcão, caixa e fila de sincronização outbox.
          </p>
        </div>

        {/* Quick PDV Action */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('pos')}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors shadow-sm"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Abrir Frente de Caixa (PDV)</span>
          </button>
        </div>
      </div>

      {/* Offline Alert Banner if simulated or real offline */}
      {!isOnline && (
        <div className="p-4 bg-amber-500/10 border border-amber-300 rounded-xl flex items-center justify-between text-xs text-amber-900">
          <div className="flex items-center gap-3">
            <WifiOff className="w-5 h-5 text-amber-600 shrink-0 animate-pulse" />
            <div>
              <div className="font-bold">Modo Offline Ativo (Fila de Contingência Local)</div>
              <div>
                O PDV continua operando sem interrupção. As vendas estão sendo salvas localmente e serão sincronizadas assim que a conexão for restabelecida.
              </div>
            </div>
          </div>
          <button
            onClick={() => onNavigate('sync')}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-semibold text-xs transition-colors shrink-0"
          >
            Ver Fila ({pendingSync.length})
          </button>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Faturamento do Dia */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
              <span>Vendas Hoje</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black font-mono text-slate-900 mt-2 tabular-nums">
              R$ {todayRevenue.toFixed(2)}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
            <span>{todaySales.length} cupom(ns) emitido(s)</span>
            <span className="font-semibold text-emerald-600">Margem: {todayMargin.toFixed(1)}%</span>
          </div>
        </div>

        {/* KPI 2: Caixa Balcão */}
        <div 
          onClick={onOpenCashModal}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div>
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
              <span>Caixa em Gaveta</span>
              <Coins className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-2 tabular-nums">
              R$ {activeSession ? activeSession.expectedCashTotal.toFixed(2) : '0,00'}
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
            <span>{activeSession ? `${activeSession.terminalName} (Aberto)` : 'Caixa Fechado'}</span>
            <span className="text-slate-800 font-semibold flex items-center gap-0.5">
              Gerenciar <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* KPI 3: Alertas de Estoque */}
        <div 
          onClick={() => onNavigate('stock')}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div>
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
              <span>Alerta de Estoque</span>
              <Package className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl font-black font-mono text-rose-600 mt-2 tabular-nums">
              {lowStockProducts.length} itens
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
            <span>Abaixo do estoque mínimo</span>
            <span className="text-slate-800 font-semibold flex items-center gap-0.5">
              Repor <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        </div>

        {/* KPI 4: Fila Outbox Sync */}
        <div 
          onClick={() => onNavigate('sync')}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div>
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
              <span>Fila Outbox Local</span>
              <Clock className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black font-mono text-slate-900 mt-2 tabular-nums">
              {pendingSync.length} pendentes
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
            <span>{outbox.filter(e => e.status === 'synced').length} confirmados</span>
            <span className="text-indigo-600 font-semibold flex items-center gap-0.5">
              Monitorar <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      </div>

      {/* Middle Row: Recent Sales & Low Stock List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Sales Widget */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
              Últimas Vendas Realizadas
            </h3>
            <button
              onClick={() => onNavigate('sales')}
              className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold"
            >
              Ver todas ({sales.length})
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {sales.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Nenhuma venda registrada ainda. Clique no PDV para efetuar a primeira venda.
              </div>
            ) : (
              sales.slice(0, 5).map(sale => (
                <div
                  key={sale.id}
                  className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 font-mono">{sale.code}</div>
                    <div className="text-[11px] text-slate-500">
                      {sale.customer?.name || 'Consumidor Final'} · {new Date(sale.createdAt).toLocaleTimeString('pt-BR')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-slate-900 tabular-nums">
                      R$ {sale.total.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-emerald-600 font-semibold uppercase">
                      {sale.payments[0]?.method || 'dinheiro'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Low Stock Warning Widget */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
            <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
              Produtos com Necessidade de Reposição
            </h3>
            <button
              onClick={() => onNavigate('stock')}
              className="text-xs text-slate-600 hover:text-slate-900 font-semibold"
            >
              Gerenciar Estoque
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {lowStockProducts.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Todos os produtos estão com níveis de estoque regulares.
              </div>
            ) : (
              lowStockProducts.slice(0, 5).map(p => (
                <div
                  key={p.id}
                  className="p-3 bg-rose-50/40 rounded-lg border border-rose-100 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      SKU: {p.sku} · Mínimo: {p.minStock} {p.unit}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold font-mono text-xs tabular-nums">
                      {p.currentStock} {p.unit}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
