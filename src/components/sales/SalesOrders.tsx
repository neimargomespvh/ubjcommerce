import React, { useState, useEffect } from 'react';
import { Sale, Branch, Company } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { syncEngine } from '../../services/syncEngine';
import { ThermalReceiptModal } from '../pos/ThermalReceiptModal';
import { 
  Receipt, 
  Search, 
  Printer, 
  XCircle, 
  CheckCircle2, 
  Clock, 
  WifiOff, 
  Eye, 
  User, 
  Calendar,
  X
} from 'lucide-react';

interface SalesOrdersProps {
  branch: Branch;
  company: Company;
}

export const SalesOrders: React.FC<SalesOrdersProps> = ({ branch, company }) => {
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedSaleForReceipt, setSelectedSaleForReceipt] = useState<Sale | null>(null);
  const [viewingSaleDetails, setViewingSaleDetails] = useState<Sale | null>(null);

  const loadSales = () => {
    setSales(erpStorage.getSales());
  };

  useEffect(() => {
    loadSales();
  }, [branch.id]);

  const handleCancelSale = (sale: Sale) => {
    const actor = erpStorage.getCurrentUser();
    if (!actor || (actor.role !== 'owner' && actor.role !== 'admin' && actor.role !== 'manager')) {
      alert('Sem permissão para cancelar vendas.');
      return;
    }
    if (sale.status === 'canceled') {
      alert('Esta venda já está cancelada.');
      return;
    }
    if (!confirm(`Confirma o cancelamento da venda ${sale.code}? Os itens serão estornados no estoque.`)) {
      return;
    }

    const updated: Sale = {
      ...sale,
      status: 'canceled',
    };
    erpStorage.saveSale(updated);

    sale.items.forEach((item) => {
      const prod = erpStorage.getProducts().find((p) => p.id === item.productId);
      const prev = prod?.currentStock ?? 0;
      erpStorage.addStockMovement({
        companyId: branch.companyId,
        branchId: branch.id,
        warehouseId: branch.id === 'branch_shopping' ? 'wh_zona_sul' : 'wh_centro_geral',
        productId: item.productId,
        productName: item.name,
        type: 'return',
        quantityDelta: item.quantity,
        previousStock: prev,
        newStock: prev + item.quantity,
        unitCost: item.costPrice,
        totalCost: item.costPrice * item.quantity,
        referenceId: sale.id,
        note: `Estorno por cancelamento da venda ${sale.code}`,
        userId: actor.id,
        userName: actor.name,
      });
    });

    syncEngine.queueEvent('sale', 'update', sale.id, updated);
    loadSales();
  };

  const filteredSales = sales.filter(s => {
    const matchesSearch =
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      (s.customer?.name && s.customer.name.toLowerCase().includes(search.toLowerCase())) ||
      (s.customer?.cpfCnpj && s.customer.cpfCnpj.includes(search));
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Vendas & Pedidos Realizados</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Histórico completo de cupons fiscais emitidos, orçamentos, cancelamentos e contingência offline.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-5 flex flex-col md:flex-row items-center gap-4">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por código (VDN-XXXX), cliente ou CPF/CNPJ..."
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-xs"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              statusFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Todas as Vendas
          </button>
          <button
            onClick={() => setStatusFilter('completed')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              statusFilter === 'completed' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Concluídas
          </button>
          <button
            onClick={() => setStatusFilter('canceled')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              statusFilter === 'canceled' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Canceladas
          </button>
        </div>
      </div>

      {/* Sales List Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto">
          {filteredSales.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              Nenhuma venda registrada até o momento. Realize uma venda rápida no PDV!
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Cliente / CPF</th>
                  <th className="py-3 px-4">Vendedor / PDV</th>
                  <th className="py-3 px-4 text-center">Itens</th>
                  <th className="py-3 px-4 text-right">Valor Total</th>
                  <th className="py-3 px-4 text-center">Pagamento</th>
                  <th className="py-3 px-4 text-center">Status Venda</th>
                  <th className="py-3 px-4 text-center">Sincronização</th>
                  <th className="py-3 px-4 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.map(sale => {
                  return (
                    <tr key={sale.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {sale.code}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {new Date(sale.createdAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{sale.customer?.name || 'Consumidor Final'}</div>
                        {sale.customer?.cpfCnpj && (
                          <div className="text-[10px] text-slate-600 font-mono">{sale.customer.cpfCnpj}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{sale.sellerName}</div>
                        <div className="text-[10px] text-slate-600">{sale.terminalId}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-700">
                        {sale.items.reduce((acc, i) => acc + i.quantity, 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        R$ {sale.total.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center uppercase font-mono text-[10px] text-slate-600">
                        {sale.payments[0]?.method || 'dinheiro'}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold">
                        {sale.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" /> Concluída
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-rose-50 text-rose-700">
                            <XCircle className="w-3 h-3" /> Cancelada
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold">
                        {sale.syncStatus === 'synced' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600">
                            <CheckCircle2 className="w-3 h-3" /> Sincronizada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 font-bold">
                            <Clock className="w-3 h-3 animate-spin" /> Fila Outbox
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setViewingSaleDetails(sale)}
                            className="p-1.5 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900"
                            title="Ver Itens"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setSelectedSaleForReceipt(sale)}
                            className="p-1.5 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900"
                            title="Imprimir Cupom Térmico"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {sale.status === 'completed' && (
                            <button
                              onClick={() => handleCancelSale(sale)}
                              className="p-1.5 hover:bg-rose-50 rounded text-rose-400 hover:text-rose-600"
                              title="Cancelar Venda"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Sale Details Drawer */}
      {viewingSaleDetails && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Detalhes da Venda {viewingSaleDetails.code}
                </h3>
                <div className="text-[11px] text-slate-500">
                  Idempotency Key: {viewingSaleDetails.idempotencyKey}
                </div>
              </div>
              <button onClick={() => setViewingSaleDetails(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-700 mb-2">Itens da Venda:</div>
                <div className="space-y-1.5">
                  {viewingSaleDetails.items.map(item => (
                    <div key={item.id} className="p-2.5 bg-slate-50 border rounded-lg flex justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.quantity} {item.unit} x R$ {item.unitPrice.toFixed(2)}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-slate-900">
                        R$ {item.subtotal.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-slate-100 rounded-lg flex justify-between text-sm font-bold">
                <span>Total da Venda:</span>
                <span className="font-mono text-emerald-700">R$ {viewingSaleDetails.total.toFixed(2)}</span>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                onClick={() => {
                  setSelectedSaleForReceipt(viewingSaleDetails);
                  setViewingSaleDetails(null);
                }}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Cupom</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Preview Modal */}
      {selectedSaleForReceipt && (
        <ThermalReceiptModal
          sale={selectedSaleForReceipt}
          company={company}
          branch={branch}
          onClose={() => setSelectedSaleForReceipt(null)}
        />
      )}
    </div>
  );
};
