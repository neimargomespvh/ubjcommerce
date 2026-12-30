import React, { useState, useEffect } from 'react';
import { Product, Branch } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { validate, ProductRules, inputErrorClass, type FieldErrors } from '../../utils/validation';
import { applyMask, onlyDigits } from '../../utils/masks';
import { syncEngine, generateUUID } from '../../services/syncEngine';
import { 
  Plus, 
  Search, 
  Edit3, 
  Package, 
  Barcode, 
  AlertTriangle, 
  Filter, 
  Check, 
  X,
  ArrowUpDown,
  Download,
  Copy,
  Power,
  Image as ImageIcon
} from 'lucide-react';

interface ProductListProps {
  branch: Branch;
  onRefreshPOS?: () => void;
}

export const ProductList: React.FC<ProductListProps> = ({ branch, onRefreshPOS }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form states for New/Edit Product
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Geral');
  const [brand, setBrand] = useState('');
  const [unit, setUnit] = useState<'UN' | 'CX' | 'KG' | 'LT' | 'M' | 'PAR'>('UN');
  const [costPrice, setCostPrice] = useState(0);
  const [markupPercent, setMarkupPercent] = useState(50);
  const [salePrice, setSalePrice] = useState(0);
  const [wholesalePrice, setWholesalePrice] = useState<number | undefined>(undefined);
  const [wholesaleMinQty, setWholesaleMinQty] = useState<number | undefined>(undefined);
  const [minStock, setMinStock] = useState(10);
  const [initialStock, setInitialStock] = useState(0);
  const [ncm, setNcm] = useState('0000.00.00');
  const [cfop, setCfop] = useState('5.102');
  const [csosn, setCsosn] = useState('102');
  const [icmsRate, setIcmsRate] = useState(0);
  const [pisRate, setPisRate] = useState(0);
  const [cofinsRate, setCofinsRate] = useState(0);
  const [imageUrl, setImageUrl] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const loadProducts = () => {
    setProducts(erpStorage.getProducts());
  };

  useEffect(() => {
    loadProducts();
  }, []);

  // Markup auto-calculation
  const handleCostChange = (cost: number) => {
    setCostPrice(cost);
    const calculatedSale = cost * (1 + markupPercent / 100);
    setSalePrice(parseFloat(calculatedSale.toFixed(2)));
  };

  const handleMarkupChange = (markup: number) => {
    setMarkupPercent(markup);
    const calculatedSale = costPrice * (1 + markup / 100);
    setSalePrice(parseFloat(calculatedSale.toFixed(2)));
  };

  const handleSalePriceChange = (price: number) => {
    setSalePrice(price);
    if (costPrice > 0) {
      const calculatedMarkup = ((price - costPrice) / costPrice) * 100;
      setMarkupPercent(parseFloat(calculatedMarkup.toFixed(1)));
    }
  };

  const openCreateModal = () => {
    const randomSku = `PROD-${Math.floor(1000 + Math.random() * 9000)}`;
    const randomBarcode = `7891${String(Math.floor(100000000 + Math.random() * 900000000))}`;
    setEditingProduct(null);
    setSku(randomSku);
    setBarcode(randomBarcode);
    setName('');
    setCategory('Alimentos');
    setBrand('');
    setUnit('UN');
    setCostPrice(10);
    setMarkupPercent(50);
    setSalePrice(15);
    setWholesalePrice(13.50);
    setWholesaleMinQty(10);
    setMinStock(15);
    setInitialStock(50);
    setNcm('2202.10.00');
    setCfop('5.102');
    setCsosn('102');
    setIcmsRate(0);
    setPisRate(0);
    setCofinsRate(0);
    setImageUrl('');
    setIsModalOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setSku(prod.sku);
    setBarcode(prod.barcode);
    setName(prod.name);
    setCategory(prod.category);
    setBrand(prod.brand);
    setUnit(prod.unit);
    setCostPrice(prod.costPrice);
    setMarkupPercent(prod.markupPercent);
    setSalePrice(prod.salePrice);
    setWholesalePrice(prod.wholesalePrice);
    setWholesaleMinQty(prod.wholesaleMinQty);
    setMinStock(prod.minStock);
    setInitialStock(prod.currentStock);
    setNcm(prod.ncm);
    setCfop(prod.cfop);
    setCsosn(prod.csosn);
    setIcmsRate(prod.icmsRate || 0);
    setPisRate(prod.pisRate || 0);
    setCofinsRate(prod.cofinsRate || 0);
    setImageUrl(prod.imageUrl || '');
    setIsModalOpen(true);
  };

  const openNewModal = () => {
    setEditingProduct(null);
    setSku('');
    setBarcode('');
    setName('');
    setCategory('Geral');
    setBrand('');
    setUnit('UN');
    setCostPrice(0);
    setMarkupPercent(50);
    setSalePrice(0);
    setWholesalePrice(undefined);
    setWholesaleMinQty(undefined);
    setMinStock(10);
    setInitialStock(0);
    setNcm('0000.00.00');
    setCfop('5.102');
    setCsosn('102');
    setIcmsRate(0);
    setPisRate(0);
    setCofinsRate(0);
    setImageUrl('');
    setIsModalOpen(true);
  };

  const handleDuplicate = (prod: Product) => {
    openEditModal({
      ...prod,
      id: '',
      sku: prod.sku + '-CP',
      barcode: '',
      name: prod.name + ' (cópia)',
    } as Product);
    setEditingProduct(null);
  };

  const toggleActive = (prod: Product) => {
    erpStorage.saveProduct({
      ...prod,
      isActive: prod.isActive === false,
      updatedAt: new Date().toISOString(),
    });
    loadProducts();
    onRefreshPOS?.();
  };

  const exportCsv = () => {
    const rows = [
      ['sku', 'barcode', 'name', 'category', 'cost', 'sale', 'stock', 'ncm', 'active'].join(';'),
      ...products.map((p) =>
        [p.sku, p.barcode, p.name, p.category, p.costPrice, p.salePrice, p.currentStock, p.ncm, p.isActive !== false].join(';')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `produtos-ubjcommerce.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };


  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validate(ProductRules, {
      name,
      sku,
      salePrice,
      costPrice,
      ncm: onlyDigits(ncm),
    } as unknown as Record<string, unknown>);
    setFieldErrors(check.errors);
    if (!check.ok) {
      alert(check.message || 'Preencha os campos obrigatórios.');
      return;
    }
    const id = editingProduct ? editingProduct.id : generateUUID();
    const now = new Date().toISOString();

    const productData: Product = {
      id,
      companyId: branch.companyId,
      sku,
      barcode,
      name,
      category,
      brand,
      unit,
      costPrice,
      markupPercent,
      salePrice,
      wholesalePrice: wholesalePrice || undefined,
      wholesaleMinQty: wholesaleMinQty || undefined,
      minStock,
      currentStock: editingProduct ? editingProduct.currentStock : initialStock,
      ncm,
      cfop,
      csosn,
      icmsRate,
      pisRate,
      cofinsRate,
      imageUrl: imageUrl || undefined,
      isActive: editingProduct?.isActive !== false,
      updatedAt: now,
    };

    erpStorage.saveProduct(productData);

    // Queue in Outbox
    syncEngine.queueEvent(
      'customer', // using synced entity queue
      editingProduct ? 'update' : 'insert',
      id,
      productData
    );

    // If new product with initial stock, create a stock adjustment movement
    if (!editingProduct && initialStock > 0) {
      erpStorage.addStockMovement({
        companyId: branch.companyId,
        branchId: branch.id,
        warehouseId: 'wh_centro_geral',
        productId: id,
        productName: name,
        type: 'adjustment',
        quantityDelta: initialStock,
        previousStock: 0,
        newStock: initialStock,
        unitCost: costPrice,
        totalCost: costPrice * initialStock,
        note: 'Saldo inicial de implantação de cadastro',
        userId: 'usr_admin',
        userName: 'Administrador',
      });
    }

    setIsModalOpen(false);
    loadProducts();
    if (onRefreshPOS) onRefreshPOS();
  };

  // Categories list
  const categories = ['all', ...Array.from(new Set(products.map(p => p.category)))];

  // Filtering
  const filtered = products.filter((p) => {
    if (!showInactive && p.isActive === false) return false;
    const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.brand || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Catálogo de Produtos & Preços</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Gestão unificada de SKU, código de barras EAN, formação de preço de venda e tributação.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Produto</span>
        </button>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="w-4 h-4" />
          CSV
        </button>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Inativos
        </label>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-5 flex flex-col md:flex-row items-center gap-4">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Buscar por nome, SKU ou código de barras..."
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto w-full md:w-auto p-1 bg-slate-100 rounded-lg">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                selectedCategory === cat
                  ? 'bg-white text-slate-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'all' ? 'Todos os Setores' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Products Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10 font-semibold">
              <tr>
                <th className="py-3 px-4">SKU / Código</th>
                <th className="py-3 px-4">Descrição do Produto</th>
                <th className="py-3 px-4">Categoria / Marca</th>
                <th className="py-3 px-4 text-right">Custo Médio</th>
                <th className="py-3 px-4 text-right">Margem %</th>
                <th className="py-3 px-4 text-right">Preço Venda</th>
                <th className="py-3 px-4 text-right">Preço Atacado</th>
                <th className="py-3 px-4 text-center">Estoque Atual</th>
                <th className="py-3 px-4 text-center">NCM / CFOP</th>
                <th className="py-3 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    Nenhum produto cadastrado com esses critérios de busca.
                  </td>
                </tr>
              ) : (
                filtered.map(p => {
                  const isLowStock = p.currentStock <= p.minStock;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono">
                        <div className="font-semibold text-slate-900">{p.sku}</div>
                        <div className="text-[10px] text-slate-600 flex items-center gap-1">
                          <Barcode className="w-3 h-3 text-slate-600" />
                          <span>{p.barcode}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-[10px] text-slate-600">Unidade: {p.unit}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{p.category}</div>
                        <div className="text-[10px] text-slate-600">{p.brand || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        R$ {p.costPrice.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {p.markupPercent.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        R$ {p.salePrice.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                        {p.wholesalePrice ? (
                          <>
                            <div>R$ {p.wholesalePrice.toFixed(2)}</div>
                            <div className="text-[10px] text-slate-600">(a partir de {p.wholesaleMinQty} {p.unit})</div>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold text-xs tabular-nums ${
                          isLowStock ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-800'
                        }`}>
                          {isLowStock && <AlertTriangle className="w-3 h-3 text-amber-600" />}
                          {p.currentStock} {p.unit}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-600">
                        <div>{p.ncm}</div>
                        <div className="text-[10px] text-slate-600">{p.cfop} · CSOSN {p.csosn}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-1.5 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900 transition-colors"
                            title="Editar"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Duplicar"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                            onClick={() => handleDuplicate(p)}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title={p.isActive === false ? 'Ativar' : 'Desativar'}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                            onClick={() => toggleActive(p)}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table summary footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
          <div>
            Total de produtos cadastrados: <span className="font-semibold text-slate-800 tabular-nums">{products.length}</span>
          </div>
          <div>
            Produtos com alerta de estoque baixo: <span className="font-semibold text-amber-700 tabular-nums">{products.filter(p => p.currentStock <= p.minStock).length}</span>
          </div>
        </div>
      </div>

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {editingProduct ? 'Editar Produto' : 'Cadastrar Novo Produto'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 overflow-y-auto space-y-4 text-xs">
              {Object.keys(fieldErrors).length > 0 && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 text-rose-800 px-3 py-2 text-[11px]">
                  {Object.values(fieldErrors).map((msg, i) => (
                    <div key={i}>• {msg}</div>
                  ))}
                </div>
              )}
              {/* Row 1: Identifiers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SKU / Código *</label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={e => setSku(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Código de Barras (EAN) *</label>
                  <input
                    type="text"
                    required
                    value={barcode}
                    onChange={e => setBarcode(onlyDigits(e.target.value, 14))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unidade *</label>
                  <select
                    value={unit}
                    onChange={e => setUnit(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="UN">UN - Unidade</option>
                    <option value="CX">CX - Caixa</option>
                    <option value="KG">KG - Quilograma</option>
                    <option value="LT">LT - Litro</option>
                    <option value="M">M - Metro</option>
                    <option value="PAR">PAR - Par</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Name & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Descrição do Produto *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Ex: Arroz Branco Tipo 1 5kg"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Categoria *</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    placeholder="Ex: Alimentos"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Row 3: Pricing & Margins */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="font-bold text-slate-800">Formação de Preço de Venda</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Custo de Aquisição (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={costPrice}
                      onChange={e => handleCostChange(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Margem de Lucro (%):</label>
                    <input
                      type="number"
                      step="0.1"
                      value={markupPercent}
                      onChange={e => handleMarkupChange(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preço Venda Varejo (R$) *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={salePrice}
                      onChange={e => handleSalePriceChange(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>

                {/* Wholesale row */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preço Atacado (Opcional R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={wholesalePrice || ''}
                      onChange={e => setWholesalePrice(parseFloat(e.target.value) || undefined)}
                      placeholder="Ex: 13.90"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Qtd Mínima p/ Atacado</label>
                    <input
                      type="number"
                      value={wholesaleMinQty || ''}
                      onChange={e => setWholesaleMinQty(parseFloat(e.target.value) || undefined)}
                      placeholder="Ex: 10"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Row 4: Stocks & Taxes */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estoque Mínimo</label>
                  <input
                    type="number"
                    value={minStock}
                    onChange={e => setMinStock(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                {!editingProduct && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Estoque Inicial</label>
                    <input
                      type="number"
                      value={initialStock}
                      onChange={e => setInitialStock(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NCM Fiscal</label>
                  <input
                    type="text"
                    value={ncm}
                    onChange={e => setNcm(applyMask('ncm', e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CFOP Padrão</label>
                  <input
                    type="text"
                    value={cfop}
                    onChange={e => setCfop(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg shadow-sm"
                >
                  Salvar Produto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
