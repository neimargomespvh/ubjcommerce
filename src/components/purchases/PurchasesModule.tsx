import React, { useState, useEffect } from 'react';
import { Supplier, Product, Branch } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { syncEngine, generateUUID } from '../../services/syncEngine';
import { Truck, Plus, PackageCheck, CheckCircle2, Search, X } from 'lucide-react';

interface PurchasesModuleProps {
  branch: Branch;
  onRefreshStock?: () => void;
}

interface PurchaseReceipt {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  receivedAt: string;
}

export const PurchasesModule: React.FC<PurchasesModuleProps> = ({ branch, onRefreshStock }) => {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [receipts, setReceipts] = useState<PurchaseReceipt[]>([
    {
      id: 'rec_01',
      invoiceNumber: 'NF-8493',
      supplierId: 'sup_01',
      supplierName: 'Atacadão de Bebidas e Alimentos Norte S.A.',
      productId: 'prod_01',
      productName: 'Café Torrado e Moído Tradicional 500g',
      quantity: 50,
      unitCost: 12.50,
      totalCost: 625.00,
      receivedAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'rec_02',
      invoiceNumber: 'NF-8493',
      supplierId: 'sup_01',
      supplierName: 'Atacadão de Bebidas e Alimentos Norte S.A.',
      productId: 'prod_02',
      productName: 'Refrigerante Cola Pet 2 Litros',
      quantity: 100,
      unitCost: 5.80,
      totalCost: 580.00,
      receivedAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState<number>(10);
  const [unitCost, setUnitCost] = useState<number>(0);
  const [generatePayable, setGeneratePayable] = useState(true);

  const loadData = () => {
    setSuppliers(erpStorage.getSuppliers());
    const prods = erpStorage.getProducts();
    setProducts(prods);
    if (prods.length > 0 && !selectedProductId) {
      setSelectedProductId(prods[0].id);
      setUnitCost(prods[0].costPrice);
    }
    const sups = erpStorage.getSuppliers();
    if (sups.length > 0 && !selectedSupplierId) {
      setSelectedSupplierId(sups[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, [branch.id]);

  const handleProductSelect = (pId: string) => {
    setSelectedProductId(pId);
    const p = products.find(prod => prod.id === pId);
    if (p) setUnitCost(p.costPrice);
  };

  const handleReceiveGoods = (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find(p => p.id === selectedProductId);
    const supplier = suppliers.find(s => s.id === selectedSupplierId);
    if (!product || !supplier || quantity <= 0 || unitCost <= 0) return;

    const totalCost = quantity * unitCost;
    const receiptId = generateUUID();

    // 1. Immutable Stock Movement
    const mov = erpStorage.addStockMovement({
      companyId: branch.companyId,
      branchId: branch.id,
      warehouseId: 'wh_centro_geral',
      productId: product.id,
      productName: product.name,
      type: 'purchase',
      quantityDelta: quantity,
      previousStock: product.currentStock,
      newStock: product.currentStock + quantity,
      unitCost,
      totalCost,
      referenceId: receiptId,
      note: `Entrada NF ${invoiceNumber} - Fornecedor: ${supplier.tradeName || supplier.name}`,
      userId: 'usr_admin',
      userName: 'Neimar Gomes (Admin)',
    });
    syncEngine.queueEvent('stock_movement', 'insert', mov.id, mov);

    // 2. Generate Account Payable
    if (generatePayable) {
      const payable = {
        id: generateUUID(),
        companyId: branch.companyId,
        branchId: branch.id,
        type: 'payable' as const,
        category: 'Fornecedores Mercadorias',
        description: `Entrada Compra NF ${invoiceNumber} - ${product.name}`,
        entityName: supplier.tradeName || supplier.name,
        documentNumber: invoiceNumber,
        amount: totalCost,
        dueDate: new Date(Date.now() + 28 * 86400000).toISOString().split('T')[0],
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
      };
      erpStorage.saveFinancialEntry(payable);
      syncEngine.queueEvent('customer', 'insert', payable.id, payable);
    }

    // 3. Save Receipt entry
    const newReceipt: PurchaseReceipt = {
      id: receiptId,
      invoiceNumber,
      supplierId: supplier.id,
      supplierName: supplier.tradeName || supplier.name,
      productId: product.id,
      productName: product.name,
      quantity,
      unitCost,
      totalCost,
      receivedAt: new Date().toISOString(),
    };
    setReceipts([newReceipt, ...receipts]);

    setIsModalOpen(false);
    setInvoiceNumber('');
    loadData();
    if (onRefreshStock) onRefreshStock();
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Compras & Entrada de Mercadorias
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Conferência de notas fiscais de fornecedores, recálculo de custo de aquisição e abastecimento de estoque.
          </p>
        </div>

        <button
          onClick={() => {
            setInvoiceNumber(`NF-${Math.floor(1000 + Math.random() * 9000)}`);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar Entrada de Nota Fiscal</span>
        </button>
      </div>

      {/* Receipts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-xs text-slate-900">
            <PackageCheck className="w-4 h-4 text-emerald-600" />
            <span>Notas de Entrada e Conferências Realizadas</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
              <tr>
                <th className="py-3 px-4">Nota Fiscal</th>
                <th className="py-3 px-4">Data Recebimento</th>
                <th className="py-3 px-4">Fornecedor</th>
                <th className="py-3 px-4">Produto Recebido</th>
                <th className="py-3 px-4 text-center">Quantidade</th>
                <th className="py-3 px-4 text-right">Custo Unitário</th>
                <th className="py-3 px-4 text-right">Valor Total</th>
                <th className="py-3 px-4 text-center">Estoque / Financeiro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {receipts.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{r.invoiceNumber}</td>
                  <td className="py-3 px-4 text-slate-500 text-[11px]">
                    {new Date(r.receivedAt).toLocaleString('pt-BR')}
                  </td>
                  <td className="py-3 px-4 font-sans font-medium text-slate-800">{r.supplierName}</td>
                  <td className="py-3 px-4 font-sans text-slate-900 font-semibold">{r.productName}</td>
                  <td className="py-3 px-4 text-center font-bold text-emerald-700 tabular-nums">
                    +{r.quantity}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-700 tabular-nums">
                    R$ {r.unitCost.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                    R$ {r.totalCost.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-center font-sans">
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded">
                      <CheckCircle2 className="w-3 h-3" /> Integrado
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL ENTRADA DE NOTA */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Entrada de Mercadoria por Nota Fiscal</h3>
              <button onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleReceiveGoods} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Número da NF-e *</label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={e => setInvoiceNumber(e.target.value)}
                    placeholder="Ex: NF-12984"
                    className="w-full px-3 py-2 border rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fornecedor *</label>
                  <select
                    value={selectedSupplierId}
                    onChange={e => setSelectedSupplierId(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg"
                  >
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>{s.tradeName || s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Item a Receber no Estoque *</label>
                <select
                  value={selectedProductId}
                  onChange={e => handleProductSelect(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.sku} - {p.name} (Atual: {p.currentStock} {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantidade Faturada *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={e => setQuantity(parseFloat(e.target.value) || 1)}
                    className="w-full px-3 py-2 border rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Custo Unitário da NF (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={unitCost}
                    onChange={e => setUnitCost(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border rounded-lg font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border rounded-lg flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700">Valor Total da Aquisição:</span>
                <span className="font-mono font-bold text-sm text-slate-900">
                  R$ {(quantity * unitCost).toFixed(2)}
                </span>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={generatePayable}
                  onChange={e => setGeneratePayable(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Gerar automaticamente conta a pagar (28 dias) no financeiro</span>
              </label>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border rounded-lg text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg"
                >
                  Confirmar Entrada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
