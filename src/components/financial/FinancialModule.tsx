import React, { useState, useEffect } from 'react';
import { FinancialEntry, Branch, Sale } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { syncEngine, generateUUID } from '../../services/syncEngine';
import { 
  Landmark, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Plus, 
  CheckCircle, 
  Calendar, 
  FileText, 
  DollarSign, 
  PieChart, 
  TrendingUp, 
  X,
  CreditCard
} from 'lucide-react';

interface FinancialModuleProps {
  branch: Branch;
}

export const FinancialModule: React.FC<FinancialModuleProps> = ({ branch }) => {
  const [entries, setEntries] = useState<FinancialEntry[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activeTab, setActiveTab] = useState<'receivable' | 'payable' | 'dre' | 'cashflow'>('receivable');
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false);

  // Form fields
  const [entryType, setEntryType] = useState<'receivable' | 'payable'>('payable');
  const [category, setCategory] = useState('Despesas Operacionais');
  const [description, setDescription] = useState('');
  const [entityName, setEntityName] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [dueDate, setDueDate] = useState<string>(new Date().toISOString().split('T')[0]);

  const loadData = () => {
    setEntries(erpStorage.getFinancialEntries());
    setSales(erpStorage.getSales());
  };

  useEffect(() => {
    loadData();
  }, [branch.id]);

  const handleCreateEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;

    const newEntry: FinancialEntry = {
      id: generateUUID(),
      companyId: branch.companyId,
      branchId: branch.id,
      type: entryType,
      category,
      description,
      entityName,
      documentNumber: `DOC-${Math.floor(1000 + Math.random() * 9000)}`,
      amount,
      dueDate,
      status: 'pending',
      installmentNumber: 1,
      totalInstallments: 1,
      createdAt: new Date().toISOString(),
    };

    erpStorage.saveFinancialEntry(newEntry);
    syncEngine.queueEvent('customer', 'insert', newEntry.id, newEntry);

    setDescription('');
    setEntityName('');
    setAmount(0);
    setIsNewEntryOpen(false);
    loadData();
  };

  const handleSettleEntry = (entry: FinancialEntry) => {
    const updated: FinancialEntry = {
      ...entry,
      status: 'paid',
      paidDate: new Date().toISOString().split('T')[0],
    };
    erpStorage.saveFinancialEntry(updated);
    syncEngine.queueEvent('customer', 'update', entry.id, updated);
    loadData();
  };

  // Summaries
  const receivables = entries.filter(e => e.type === 'receivable');
  const payables = entries.filter(e => e.type === 'payable');

  const totalReceivablesPending = receivables
    .filter(e => e.status === 'pending')
    .reduce((acc, e) => acc + e.amount, 0);

  const totalPayablesPending = payables
    .filter(e => e.status === 'pending')
    .reduce((acc, e) => acc + e.amount, 0);

  // DRE Calculations
  const grossRevenue = sales.reduce((acc, s) => acc + (s.status === 'completed' ? s.total : 0), 0);
  const discountsTotal = sales.reduce((acc, s) => acc + (s.status === 'completed' ? s.discountTotal : 0), 0);
  const netRevenue = grossRevenue;
  const cmvTotal = sales.reduce((acc, s) => acc + (s.status === 'completed' ? s.totalCost : 0), 0);
  const grossProfit = netRevenue - cmvTotal;
  const operationalExpenses = payables
    .filter(e => e.status === 'paid')
    .reduce((acc, e) => acc + e.amount, 0);
  const netOperatingIncome = grossProfit - operationalExpenses;

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Gestão Financeira & DRE</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Controle de fluxo de caixa, títulos a pagar/receber e demonstração gerencial de resultados.
          </p>
        </div>

        <button
          onClick={() => {
            setEntryType(activeTab === 'payable' ? 'payable' : 'receivable');
            setIsNewEntryOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Lançamento Financeiro</span>
        </button>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">A Receber em Aberto</div>
          <div className="text-xl font-black font-mono text-emerald-600 mt-1 tabular-nums">
            R$ {totalReceivablesPending.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">Clientes / Parcelas crediário</div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">A Pagar em Aberto</div>
          <div className="text-xl font-black font-mono text-rose-600 mt-1 tabular-nums">
            R$ {totalPayablesPending.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">Fornecedores & Despesas fixas</div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Faturamento Bruto (Mês)</div>
          <div className="text-xl font-black font-mono text-slate-900 mt-1 tabular-nums">
            R$ {grossRevenue.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">{sales.length} vendas registradas</div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Resultado Operacional</div>
          <div className={`text-xl font-black font-mono mt-1 tabular-nums ${netOperatingIncome >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            R$ {netOperatingIncome.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">Lucro líquido DRE gerencial</div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-lg self-start mb-4">
        <button
          onClick={() => setActiveTab('receivable')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeTab === 'receivable' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Contas a Receber ({receivables.length})
        </button>
        <button
          onClick={() => setActiveTab('payable')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeTab === 'payable' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Contas a Pagar ({payables.length})
        </button>
        <button
          onClick={() => setActiveTab('dre')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeTab === 'dre' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          DRE Gerencial
        </button>
      </div>

      {/* TAB CONTENT: A RECEBER OU A PAGAR */}
      {(activeTab === 'receivable' || activeTab === 'payable') && (
        <div className="flex-1 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="py-3 px-4">Documento</th>
                  <th className="py-3 px-4">Descrição</th>
                  <th className="py-3 px-4">Cliente / Fornecedor</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Vencimento</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(activeTab === 'receivable' ? receivables : payables).map(entry => {
                  const isPaid = entry.status === 'paid';
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        {entry.documentNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{entry.description}</td>
                      <td className="py-3 px-4 text-slate-600">{entry.entityName}</td>
                      <td className="py-3 px-4 text-slate-500">{entry.category}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {new Date(entry.dueDate + 'T00:00:00').toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        R$ {entry.amount.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                          isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {isPaid ? <CheckCircle className="w-3 h-3" /> : null}
                          {isPaid ? 'Liquidado' : 'Em Aberto'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {!isPaid && (
                          <button
                            onClick={() => handleSettleEntry(entry)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold transition-colors"
                          >
                            Dar Baixa
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT: DRE GERENCIAL */}
      {activeTab === 'dre' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 max-w-2xl mx-auto w-full overflow-y-auto">
          <div className="border-b border-slate-200 pb-4 mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Demonstração do Resultado do Exercício (DRE Gerencial)
            </h3>
            <p className="text-xs text-slate-500">
              Competência consolidada do período atual para apuração de lucro líquido comercial.
            </p>
          </div>

          <div className="space-y-3 text-xs font-mono">
            {/* 1. Receita Bruta */}
            <div className="flex justify-between p-2.5 bg-slate-50 rounded-lg">
              <span className="font-semibold text-slate-800">(+) RECEITA BRUTA DE VENDAS</span>
              <span className="font-bold text-slate-900 tabular-nums">R$ {grossRevenue.toFixed(2)}</span>
            </div>

            {/* 2. Deduções */}
            <div className="flex justify-between px-3 text-slate-600">
              <span>(-) Deduções / Descontos Concedidos</span>
              <span className="text-rose-600 tabular-nums">-R$ {discountsTotal.toFixed(2)}</span>
            </div>

            {/* 3. Receita Líquida */}
            <div className="flex justify-between p-2.5 bg-slate-100 rounded-lg font-bold text-slate-900">
              <span>(=) RECEITA OPERACIONAL LÍQUIDA</span>
              <span className="tabular-nums">R$ {netRevenue.toFixed(2)}</span>
            </div>

            {/* 4. CMV */}
            <div className="flex justify-between px-3 text-slate-600">
              <span>(-) Custo das Mercadorias Vendidas (CMV)</span>
              <span className="text-rose-600 tabular-nums">-R$ {cmvTotal.toFixed(2)}</span>
            </div>

            {/* 5. Lucro Bruto */}
            <div className="flex justify-between p-2.5 bg-emerald-50 rounded-lg font-bold text-emerald-800">
              <span>(=) LUCRO BRUTO COMERCIAL</span>
              <span className="tabular-nums">R$ {grossProfit.toFixed(2)}</span>
            </div>

            {/* 6. Despesas Operacionais */}
            <div className="flex justify-between px-3 text-slate-600">
              <span>(-) Despesas Administrativas & Operacionais Pagas</span>
              <span className="text-rose-600 tabular-nums">-R$ {operationalExpenses.toFixed(2)}</span>
            </div>

            {/* 7. Resultado Líquido */}
            <div className={`flex justify-between p-3 rounded-lg font-black text-sm text-white ${
              netOperatingIncome >= 0 ? 'bg-slate-900' : 'bg-rose-900'
            }`}>
              <span>(=) RESULTADO OPERACIONAL LÍQUIDO</span>
              <span className="tabular-nums text-emerald-400">R$ {netOperatingIncome.toFixed(2)}</span>
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW FINANCIAL ENTRY MODAL */}
      {isNewEntryOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Novo Lançamento Financeiro</h3>
              <button onClick={() => setIsNewEntryOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateEntry} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tipo de Título *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEntryType('receivable')}
                    className={`py-2 rounded-lg font-semibold text-center border ${
                      entryType === 'receivable' ? 'bg-emerald-50 border-emerald-500 text-emerald-800' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    A Receber (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryType('payable')}
                    className={`py-2 rounded-lg font-semibold text-center border ${
                      entryType === 'payable' ? 'bg-rose-50 border-rose-500 text-rose-800' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    A Pagar (-)
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descrição / Histórico *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Ex: Aluguel do Galpão Comercial"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pessoa / Fornecedor / Cliente *</label>
                <input
                  type="text"
                  required
                  value={entityName}
                  onChange={e => setEntityName(e.target.value)}
                  placeholder="Ex: Imobiliária Central"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount || ''}
                    onChange={e => setAmount(parseFloat(e.target.value) || 0)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data de Vencimento *</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewEntryOpen(false)}
                  className="px-4 py-2 border rounded-lg text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                >
                  Confirmar Título
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
