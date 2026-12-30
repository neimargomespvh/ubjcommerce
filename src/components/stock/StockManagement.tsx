import React, { useState, useEffect } from 'react';
import { Product, StockMovement, Branch, Warehouse } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { syncEngine, generateUUID } from '../../services/syncEngine';
import { 
  Boxes, 
  ArrowUpRight, 
  ArrowDownLeft, 
  ArrowRightLeft, 
  AlertTriangle, 
  Search, 
  Plus, 
  History, 
  CheckCircle2, 
  SlidersHorizontal 
} from 'lucide-react';

interface StockManagementProps {
  branch: Branch;
  branches: Branch[];
}

export const StockManagement: React.FC<StockManagementProps> = ({ branch, branches }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [activeTab, setActiveTab] = useState<'balances' | 'ledger' | 'adjustment' | 'transfer'>('balances');
  const [search, setSearch] = useState('');

  // Adjustment Modal / Form
  const [selectedProductId, setSelectedProductId] = useState('');
  const [movementType, setMovementType] = useState<'adjustment' | 'loss' | 'purchase'>('adjustment');
  const [quantityDelta, setQuantityDelta] = useState<number>(0);
  const [justification, setJustification] = useState('');

  // Transfer Form
  const [transferTargetBranchId, setTransferTargetBranchId] = useState<string>(
    branches.find(b => b.id !== branch.id)?.id || ''
  );
  const [transferQty, setTransferQty] = useState<number>(1);

  const loadData = () => {
    setProducts(erpStorage.getProducts());
    setMovements(erpStorage.getStockMovements());
  };

  useEffect(() => {
    loadData();
    if (products.length > 0 && !selectedProductId) {
      setSelectedProductId(products[0].id);
    }
  }, [branch.id]);

  // Handle Adjustment Submit (Produces immutable entry)
  const handleAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find(p => p.id === selectedProductId);
    if (!product || quantityDelta === 0) return;

    const previousStock = product.currentStock;
    const newStock = previousStock + quantityDelta;

    const mov = erpStorage.addStockMovement({
      companyId: branch.companyId,
      branchId: branch.id,
      warehouseId: 'wh_centro_geral',
      productId: product.id,
      productName: product.name,
      type: movementType,
      quantityDelta,
      previousStock,
      newStock,
      unitCost: product.costPrice,
      totalCost: Math.abs(quantityDelta) * product.costPrice,
      note: justification || `Ajuste manual de estoque (${movementType})`,
      userId: 'usr_admin',
      userName: 'Neimar Gomes (Admin)',
    });

    syncEngine.queueEvent('stock_movement', 'insert', mov.id, mov);

    setQuantityDelta(0);
    setJustification('');
    loadData();
    setActiveTab('ledger');
  };

  // Handle Transfer between Branches
  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find(p => p.id === selectedProductId);
    const targetBranch = branches.find(b => b.id === transferTargetBranchId);
    if (!product || !targetBranch || transferQty <= 0) return;

    if (transferQty > product.currentStock) {
      alert(`Quantidade de transferência (${transferQty}) excede o saldo em estoque (${product.currentStock})!`);
      return;
    }

    const transferId = generateUUID();

    // 1. Outflow from current branch
    const movOut = erpStorage.addStockMovement({
      companyId: branch.companyId,
      branchId: branch.id,
      warehouseId: 'wh_centro_geral',
      productId: product.id,
      productName: product.name,
      type: 'transfer_out',
      quantityDelta: -transferQty,
      previousStock: product.currentStock,
      newStock: product.currentStock - transferQty,
      unitCost: product.costPrice,
      totalCost: transferQty * product.costPrice,
      referenceId: transferId,
      note: `Transferência expedida para: ${targetBranch.name}`,
      userId: 'usr_admin',
      userName: 'Neimar Gomes (Admin)',
    });
    syncEngine.queueEvent('stock_movement', 'insert', movOut.id, movOut);

    // 2. Inflow into target branch
    const movIn = erpStorage.addStockMovement({
      companyId: targetBranch.companyId,
      branchId: targetBranch.id,
      warehouseId: 'wh_zona_sul',
      productId: product.id,
      productName: product.name,
      type: 'transfer_in',
      quantityDelta: transferQty,
      previousStock: 0,
      newStock: transferQty,
      unitCost: product.costPrice,
      totalCost: transferQty * product.costPrice,
      referenceId: transferId,
      note: `Transferência recebida da: ${branch.name}`,
      userId: 'usr_admin',
      userName: 'Neimar Gomes (Admin)',
    });
    syncEngine.queueEvent('stock_movement', 'insert', movIn.id, movIn);

    setTransferQty(1);
    loadData();
    setActiveTab('ledger');
  };

  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Estoque & Razão de Movimentos</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Controle de inventário com livro razão imutável: cada alteração física gera um registro auditável.
          </p>
        </div>

        {/* Tab switch */}
        <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('balances')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'balances' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Saldos em Loja
          </button>
          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'ledger' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Razão Imutável ({movements.length})
          </button>
          <button
            onClick={() => setActiveTab('adjustment')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'adjustment' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ajustar / Inventário
          </button>
          <button
            onClick={() => setActiveTab('transfer')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'transfer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Transferência Filiais
          </button>
        </div>
      </div>

      {/* TAB 1: SALDOS ATUAIS */}
      {activeTab === 'balances' && (
        <div className="flex-1 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Filtrar produtos por SKU ou descrição..."
                className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Filial Ativa: <span className="font-bold text-slate-800">{branch.name}</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 font-semibold">
                <tr>
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Produto</th>
                  <th className="py-3 px-4 text-center">Unidade</th>
                  <th className="py-3 px-4 text-right">Custo Médio</th>
                  <th className="py-3 px-4 text-right">Estoque Mínimo</th>
                  <th className="py-3 px-4 text-center">Saldo Físico</th>
                  <th className="py-3 px-4 text-right">Valor Total em Estoque</th>
                  <th className="py-3 px-4 text-center">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filteredProducts.map(p => {
                  const isLow = p.currentStock <= p.minStock;
                  const totalVal = p.currentStock * p.costPrice;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-800">{p.sku}</td>
                      <td className="py-3 px-4 font-sans font-medium text-slate-900">{p.name}</td>
                      <td className="py-3 px-4 text-center text-slate-600">{p.unit}</td>
                      <td className="py-3 px-4 text-right tabular-nums">R$ {p.costPrice.toFixed(2)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-500">{p.minStock}</td>
                      <td className="py-3 px-4 text-center font-bold tabular-nums">
                        <span className={`px-2 py-0.5 rounded ${isLow ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-800'}`}>
                          {p.currentStock}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                        R$ {totalVal.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center font-sans">
                        {isLow ? (
                          <span className="text-[11px] text-amber-700 font-semibold flex items-center justify-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            Abaixo do Mínimo
                          </span>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-semibold flex items-center justify-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Normal
                          </span>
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

      {/* TAB 2: RAZÃO IMUTÁVEL DE MOVIMENTOS */}
      {activeTab === 'ledger' && (
        <div className="flex-1 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-700" />
              <span className="text-xs font-bold text-slate-900">Histórico de Transações de Estoque (Auditoria)</span>
            </div>
            <div className="text-[11px] text-slate-500">
              Registros imutáveis com rastreio de operador e saldo anterior
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {movements.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                Nenhuma movimentação de estoque registrada até o momento.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Data / Hora</th>
                    <th className="py-2.5 px-4">Tipo Movimento</th>
                    <th className="py-2.5 px-4">Produto</th>
                    <th className="py-2.5 px-4 text-right">Saldo Anterior</th>
                    <th className="py-2.5 px-4 text-right">Variação</th>
                    <th className="py-2.5 px-4 text-right">Novo Saldo</th>
                    <th className="py-2.5 px-4">Justificativa / Documento</th>
                    <th className="py-2.5 px-4">Operador</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {movements.map(m => {
                    const isPositive = m.quantityDelta > 0;
                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 text-slate-500 text-[11px]">
                          {new Date(m.createdAt).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-3 px-4 font-sans font-semibold">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                            m.type === 'sale'
                              ? 'bg-rose-50 text-rose-700'
                              : m.type === 'purchase'
                              ? 'bg-emerald-50 text-emerald-700'
                              : m.type.includes('transfer')
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}>
                            {isPositive ? <ArrowDownLeft className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                            {m.type === 'sale' ? 'Venda PDV' : m.type === 'purchase' ? 'Entrada Compra' : m.type}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-sans font-medium text-slate-900">{m.productName}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-600">{m.previousStock}</td>
                        <td className={`py-3 px-4 text-right font-bold tabular-nums ${isPositive ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {isPositive ? `+${m.quantityDelta}` : m.quantityDelta}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">{m.newStock}</td>
                        <td className="py-3 px-4 font-sans text-slate-600 text-[11px] truncate max-w-xs">{m.note}</td>
                        <td className="py-3 px-4 font-sans text-slate-500 text-[11px]">{m.userName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: AJUSTE / INVENTÁRIO */}
      {activeTab === 'adjustment' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 max-w-xl mx-auto w-full">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-200">
            <SlidersHorizontal className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="font-bold text-sm text-slate-900">Lançamento de Ajuste de Estoque</h3>
              <p className="text-xs text-slate-500">Gera um movimento rastreável no Livro Razão.</p>
            </div>
          </div>

          <form onSubmit={handleAdjustmentSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Selecione o Produto *</label>
              <select
                value={selectedProductId}
                onChange={e => setSelectedProductId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.sku} - {p.name} (Atual: {p.currentStock} {p.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tipo de Movimento *</label>
              <select
                value={movementType}
                onChange={e => setMovementType(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              >
                <option value="adjustment">Ajuste de Inventário / Conferência Físico</option>
                <option value="loss">Avaria / Perda / Vencimento</option>
                <option value="purchase">Entrada Manual Avulsa</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Quantidade da Variação (+ para entrada, - para saída) *
              </label>
              <input
                type="number"
                step="1"
                required
                value={quantityDelta || ''}
                onChange={e => setQuantityDelta(parseFloat(e.target.value) || 0)}
                placeholder="Ex: +10 ou -5"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Justificativa / Motivo da Auditoria *</label>
              <input
                type="text"
                required
                value={justification}
                onChange={e => setJustification(e.target.value)}
                placeholder="Ex: Contagem de inventário físico realizada em 06/11"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Registrar Ajuste no Livro Razão</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: TRANSFERÊNCIA ENTRE FILIAIS */}
      {activeTab === 'transfer' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 max-w-xl mx-auto w-full">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-200">
            <ArrowRightLeft className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="font-bold text-sm text-slate-900">Transferência entre Filiais</h3>
              <p className="text-xs text-slate-500">
                Transfira mercadorias da <strong className="text-slate-800">{branch.name}</strong> para outra filial.
              </p>
            </div>
          </div>

          <form onSubmit={handleTransferSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Filial de Destino *</label>
              <select
                value={transferTargetBranchId}
                onChange={e => setTransferTargetBranchId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              >
                {branches
                  .filter(b => b.id !== branch.id)
                  .map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.city}/{b.state})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Produto a Transferir *</label>
              <select
                value={selectedProductId}
                onChange={e => setSelectedProductId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.sku} - {p.name} (Saldo disponível: {p.currentStock} {p.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Quantidade a Transferir *</label>
              <input
                type="number"
                min="1"
                required
                value={transferQty}
                onChange={e => setTransferQty(parseFloat(e.target.value) || 1)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm flex items-center justify-center gap-2"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>Concluir Transferência Interfilial</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
