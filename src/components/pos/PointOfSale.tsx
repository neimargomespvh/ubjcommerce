import React, { useState, useEffect, useRef } from 'react';
import { 
  Product, 
  SaleItem, 
  PaymentMethod, 
  SalePayment, 
  Sale, 
  Branch, 
  UserProfile, 
  CashSession,
  Customer 
} from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { applyMask, unmask } from '../../utils/masks';
import { emitNfceForSale, getFiscalGatewayConfig, applyNfceToSale } from '../../services/sefazNfceService';
import { syncEngine, generateUUID, generateIdempotencyKey } from '../../services/syncEngine';
import { ThermalReceiptModal } from './ThermalReceiptModal';
import { 
  Search, 
  Barcode, 
  Plus, 
  Minus, 
  Trash2, 
  CreditCard, 
  Banknote, 
  QrCode, 
  User, 
  Tag, 
  CheckCircle, 
  AlertCircle,
  Clock,
  Printer,
  Sparkles,
  ShoppingBag,
  Percent
} from 'lucide-react';

interface PointOfSaleProps {
  branch: Branch;
  user: UserProfile;
  activeSession: CashSession | null;
  onOpenCashModal: () => void;
  isOnline: boolean;
}

export const PointOfSale: React.FC<PointOfSaleProps> = ({
  branch,
  user,
  activeSession,
  onOpenCashModal,
  isOnline,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<{ id?: string; name: string; cpfCnpj?: string }>({
    name: 'Consumidor Final',
    cpfCnpj: '',
  });

  // Global discount
  const [globalDiscountPercent, setGlobalDiscountPercent] = useState<number>(0);

  // Payment Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('dinheiro');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [installments, setInstallments] = useState<number>(1);

  // Completed sale receipt modal
  const [lastCompletedSale, setLastCompletedSale] = useState<Sale | null>(null);

  // Quick feedback toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [heldSales, setHeldSales] = useState<Array<{ id: string; label: string; cart: SaleItem[]; customer: { id?: string; name: string; cpfCnpj?: string }; createdAt: string }>>([]);
  const [showHeld, setShowHeld] = useState(false);
  const [customerDoc, setCustomerDoc] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadData = () => {
    setProducts(erpStorage.getProducts().filter((p) => p.isActive !== false));
    setCustomers(erpStorage.getCustomers());
    setHeldSales(erpStorage.getHeldSales() as typeof heldSales);
  };

  useEffect(() => {
    loadData();
    searchInputRef.current?.focus();
  }, [branch.id]);

  // Keyboard shortcut handler (F2, F4, F7, F8, F9)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid shortcuts when typing in inputs except for F keys
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'F6') {
        e.preventDefault();
        holdCurrentSale();
      } else if (e.key === 'F4') {
        e.preventDefault();
        const disc = prompt('Informe a % de desconto geral:', String(globalDiscountPercent));
        if (disc !== null) {
          const val = Math.min(100, Math.max(0, parseFloat(disc) || 0));
          setGlobalDiscountPercent(val);
        }
      } else if (e.key === 'F7') {
        e.preventDefault();
        onOpenCashModal();
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (cart.length > 0 && activeSession) {
          openPaymentModal();
        }
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (cart.length > 0) {
          if (confirm('Deseja cancelar o carrinho atual?')) {
            clearCart();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, activeSession, globalDiscountPercent]);

  // Fast Cart Operations
  const addToCart = (product: Product, quantity = 1) => {
    if (product.currentStock <= 0) {
      setToastMessage('Estoque insuficiente: ' + product.name);
      setTimeout(() => setToastMessage(null), 2500);
      return;
    }

    if (product.currentStock <= 0) {
      showToast(`Atenção: Produto ${product.name} sem estoque disponível!`);
    }

    setCart(prev => {
      const existingIdx = prev.findIndex(item => item.productId === product.id);
      if (existingIdx >= 0) {
        const next = [...prev];
        const newQty = next[existingIdx].quantity + quantity;
        const unitPrice = getEffectivePrice(product, newQty);
        next[existingIdx].quantity = newQty;
        next[existingIdx].unitPrice = unitPrice;
        next[existingIdx].subtotal = (newQty * unitPrice) - next[existingIdx].discount;
        return next;
      } else {
        const unitPrice = getEffectivePrice(product, quantity);
        const newItem: SaleItem = {
          id: generateUUID(),
          productId: product.id,
          sku: product.sku,
          barcode: product.barcode,
          name: product.name,
          unit: product.unit,
          quantity,
          unitPrice,
          discount: 0,
          subtotal: quantity * unitPrice,
          costPrice: product.costPrice,
        };
        return [...prev, newItem];
      }
    });

    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  const getEffectivePrice = (product: Product, qty: number): number => {
    if (product.wholesalePrice && product.wholesaleMinQty && qty >= product.wholesaleMinQty) {
      return product.wholesalePrice;
    }
    return product.salePrice;
  };

  const updateItemQuantity = (itemId: string, newQty: number) => {
    if (newQty <= 0) {
      removeItem(itemId);
      return;
    }
    setCart(prev =>
      prev.map(item => {
        if (item.id === itemId) {
          const product = products.find(p => p.id === item.productId);
          const unitPrice = product ? getEffectivePrice(product, newQty) : item.unitPrice;
          return {
            ...item,
            quantity: newQty,
            unitPrice,
            subtotal: (newQty * unitPrice) - item.discount,
          };
        }
        return item;
      })
    );
  };

  const removeItem = (itemId: string) => {
    setCart(prev => prev.filter(item => item.id !== itemId));
  };

  const holdCurrentSale = () => {
    if (cart.length === 0) {
      setToastMessage('Carrinho vazio — nada para suspender.');
      setTimeout(() => setToastMessage(null), 2000);
      return;
    }
    const entry = {
      id: `hold_${Date.now()}`,
      label: selectedCustomer.name || 'Consumidor',
      cart: [...cart],
      customer: { ...selectedCustomer, cpfCnpj: customerDoc || selectedCustomer.cpfCnpj },
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...heldSales].slice(0, 20);
    setHeldSales(next);
    erpStorage.saveHeldSales(next);
    setCart([]);
    setGlobalDiscountPercent(0);
    setToastMessage(`Venda suspensa (#${next.length} em espera)`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const restoreHeldSale = (id: string) => {
    const entry = heldSales.find((h) => h.id === id);
    if (!entry) return;
    if (cart.length > 0 && !window.confirm('Substituir o carrinho atual pela venda em espera?')) return;
    setCart(entry.cart);
    setSelectedCustomer(entry.customer);
    setCustomerDoc(entry.customer.cpfCnpj || '');
    const next = heldSales.filter((h) => h.id !== id);
    setHeldSales(next);
    erpStorage.saveHeldSales(next);
    setShowHeld(false);
    setToastMessage('Venda em espera restaurada');
    setTimeout(() => setToastMessage(null), 2000);
  };

  const clearCart = () => {
    setCart([]);
    setGlobalDiscountPercent(0);
    setSelectedCustomer({ name: 'Consumidor Final', cpfCnpj: '' });
  };

  // Search or Barcode Submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    // Check quantity multiplier prefix like "5*7891000100101"
    let targetBarcode = searchQuery.trim();
    let qty = 1;
    if (searchQuery.includes('*')) {
      const parts = searchQuery.split('*');
      const parsedQty = parseFloat(parts[0]);
      if (!isNaN(parsedQty) && parsedQty > 0) {
        qty = parsedQty;
        targetBarcode = parts[1].trim();
      }
    }

    // Direct Barcode or SKU match
    const matched = products.find(
      p => p.barcode.toLowerCase() === targetBarcode.toLowerCase() || 
           p.sku.toLowerCase() === targetBarcode.toLowerCase()
    );

    if (matched) {
      addToCart(matched, qty);
    } else {
      // Fuzzy name match
      const filtered = products.filter(p => 
        p.name.toLowerCase().includes(targetBarcode.toLowerCase())
      );
      if (filtered.length === 1) {
        addToCart(filtered[0], qty);
      } else if (filtered.length === 0) {
        showToast(`Nenhum produto encontrado para: "${targetBarcode}"`);
      }
    }
  };

  // Calculations
  const rawSubtotal = cart.reduce((acc, i) => acc + (i.quantity * i.unitPrice), 0);
  const itemsDiscount = cart.reduce((acc, i) => acc + i.discount, 0);
  const globalDiscountValue = (rawSubtotal * globalDiscountPercent) / 100;
  const totalDiscount = itemsDiscount + globalDiscountValue;
  const totalFinal = Math.max(0, rawSubtotal - totalDiscount);
  const totalCost = cart.reduce((acc, i) => acc + (i.quantity * i.costPrice), 0);
  const grossMargin = totalFinal > 0 ? ((totalFinal - totalCost) / totalFinal) * 100 : 0;

  // Open Payment Modal
  const openPaymentModal = () => {
    if (!activeSession) {
      alert('É necessário abrir o caixa antes de fechar uma venda.');
      onOpenCashModal();
      return;
    }
    setCashTendered(totalFinal.toFixed(2));
    setIsPaymentModalOpen(true);
  };

  // Finalize Sale (Single atomic transaction)
  const handleFinalizeSale = async () => {
    if (!activeSession) return;

    const saleId = generateUUID();
    const seq = erpStorage.nextSaleSequence(activeSession.terminalId);
    const saleCode = `VDN-${activeSession.terminalId.slice(-4).toUpperCase()}-${String(seq).padStart(6, '0')}`;
    const idempotencyKey = generateIdempotencyKey('sale', saleId);

    // Compute payment details
    const tenderedVal = parseFloat(cashTendered) || 0;
    if (selectedMethod === 'dinheiro') {
      if (tenderedVal + 1e-9 < totalFinal) {
        setToastMessage('Valor em dinheiro insuficiente para o total da venda.');
        setTimeout(() => setToastMessage(null), 3000);
        return;
      }
    }
    const changeVal = selectedMethod === 'dinheiro' ? Math.max(0, tenderedVal - totalFinal) : 0;
    const payAmount = selectedMethod === 'dinheiro' ? totalFinal : totalFinal;

    const payment: SalePayment = {
      id: generateUUID(),
      method: selectedMethod,
      amount: totalFinal,
      installments: selectedMethod === 'credito' ? installments : 1,
      paidAmount: tenderedVal,
      changeAmount: changeVal,
      pixTxId: selectedMethod === 'pix' ? `PIX_${Date.now().toString(36)}` : undefined,
    };

    const newSale: Sale = {
      id: saleId,
      companyId: branch.companyId,
      branchId: branch.id,
      warehouseId: branch.id === 'branch_shopping' ? 'wh_zona_sul' : 'wh_centro_geral',
      cashSessionId: activeSession.id,
      code: saleCode,
      type: 'sale',
      status: 'completed',
      items: cart,
      subtotal: rawSubtotal,
      discountTotal: totalDiscount,
      total: totalFinal,
      totalCost,
      grossMargin,
      payments: [payment],
      customer: {
        id: selectedCustomer.id,
        name: selectedCustomer.name || 'Consumidor Final',
        cpfCnpj: (customerDoc ? unmask('cpfCnpj', customerDoc) : selectedCustomer.cpfCnpj) || undefined,
      },
      sellerId: user.id,
      sellerName: user.name,
      terminalId: activeSession.terminalId,
      isOffline: !isOnline,
      syncStatus: 'pending',
      idempotencyKey,
      fiscalKey: undefined,
      fiscalStatus: 'pendente',
      createdAt: new Date().toISOString(),
      syncedAt: undefined,
    };

    // 1. Save Sale locally
    erpStorage.saveSale(newSale);

    // 1b. NFC-e via Focus NFe → SEFAZ (ou simulação/contingência)
    try {
      const companies = erpStorage.getCompanies();
      const company = companies.find((c) => c.id === branch.companyId) || companies[0];
      if (company) {
        const fiscalCfg = getFiscalGatewayConfig();
        if (fiscalCfg.autoEmitOnSale !== false) {
          const nfce = await emitNfceForSale(newSale, company, branch);
          const updated = applyNfceToSale(newSale, nfce);
          Object.assign(newSale, updated);
          erpStorage.saveSale(newSale);
          if (nfce.mensagem) {
            setToastMessage(nfce.ok ? `NFC-e: ${nfce.mensagem}` : `NFC-e: ${nfce.mensagem}`);
            setTimeout(() => setToastMessage(null), 4000);
          }
        }
      }
    } catch (err) {
      console.warn('[pdv] NFC-e', err);
    }


    // 2. Reduce Stock with Immutable Stock Movement entries
    cart.forEach(item => {
      erpStorage.addStockMovement({
        companyId: branch.companyId,
        branchId: branch.id,
        warehouseId: branch.id === 'branch_shopping' ? 'wh_zona_sul' : 'wh_centro_geral',
        productId: item.productId,
        productName: item.name,
        type: 'sale',
        quantityDelta: -item.quantity,
        previousStock: (products.find(p => p.id === item.productId)?.currentStock || 0),
        newStock: (products.find(p => p.id === item.productId)?.currentStock || 0) - item.quantity,
        unitCost: item.costPrice,
        totalCost: item.costPrice * item.quantity,
        referenceId: saleId,
        note: `Venda ${saleCode} - PDV ${activeSession.terminalId}`,
        userId: user.id,
        userName: user.name,
      });
    });

    // 3. Update active Cash Session totals
    if (selectedMethod === 'dinheiro') {
      activeSession.cashSalesTotal += totalFinal;
      activeSession.expectedCashTotal += totalFinal;
    } else if (selectedMethod === 'pix') {
      activeSession.pixSalesTotal += totalFinal;
    } else if (selectedMethod === 'debito' || selectedMethod === 'credito') {
      activeSession.cardSalesTotal += totalFinal;
    } else if (selectedMethod === 'crediario') {
      activeSession.creditSalesTotal += totalFinal;
      // Also generate a Financial Receivable Entry for crediario
      erpStorage.saveFinancialEntry({
        id: generateUUID(),
        companyId: branch.companyId,
        branchId: branch.id,
        type: 'receivable',
        category: 'Crediário PDV',
        description: `Venda Crediário ${saleCode} - ${selectedCustomer.name}`,
        entityName: selectedCustomer.name,
        documentNumber: saleCode,
        amount: totalFinal,
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        status: 'pending',
        paymentMethod: 'crediario',
        createdAt: new Date().toISOString(),
      });
    }
    erpStorage.saveCashSession(activeSession);

    // 4. Queue into Outbox with Idempotency Key
    syncEngine.queueEvent('sale', 'insert', saleId, newSale);

    // 5. Clean up & show Receipt
    setIsPaymentModalOpen(false);
    clearCart();
    loadData();
    setLastCompletedSale(newSale);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const filteredProducts = searchQuery.trim()
    ? products.filter(
        p =>
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.barcode.includes(searchQuery) ||
          p.sku.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : products.slice(0, 10);

  return (
    <div data-testid="pos-screen" className="flex-1 flex flex-col xl:flex-row h-full overflow-hidden bg-slate-100">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 text-xs border border-slate-700 animate-fade-in">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* LEFT COLUMN: Fast Product Search & Grid */}
      <div className="flex-1 flex flex-col p-4 md:p-6 overflow-hidden">
        {/* Top Search Bar with barcode scanning */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-4">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Digite nome, SKU ou passe o leitor de código de barras (Ex: 5*7891000100101) [F2]"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs transition-colors shrink-0 flex items-center gap-2"
            >
              <Barcode className="w-4 h-4" />
              <span>Inserir Item</span>
            </button>
          </form>

          {/* Quick Shortcuts Bar */}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span className="font-semibold text-slate-700">Atalhos:</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800 font-mono">F2</kbd> Buscar</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800 font-mono">F4</kbd> Desconto</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800 font-mono">F7</kbd> Sangria/Caixa</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800 font-mono">F6</kbd> Suspender</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800 font-mono">F8</kbd> Finalizar</span>
            <span><kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800 font-mono">F9</kbd> Cancelar</span>
          </div>
        </div>

        {/* Quick Product Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
            {searchQuery.trim() ? `Resultados da busca (${filteredProducts.length})` : 'Itens Rápidos de Balcão'}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
            {filteredProducts.map(product => {
              const inStock = product.currentStock > 0;
              return (
                <button
                  key={product.id}
                  data-testid={`pos-product-${product.id}`}
                  onClick={() => addToCart(product, 1)}
                  className={`p-3.5 bg-white border rounded-xl text-left transition-all flex flex-col justify-between hover:shadow-md hover:border-emerald-500 group ${
                    inStock ? 'border-slate-200' : 'border-rose-200 bg-rose-50/20'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                      <span className="font-mono">{product.sku}</span>
                      <span className="font-medium text-slate-600">{product.category}</span>
                    </div>
                    <div className="font-semibold text-xs text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-2">
                      {product.name}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        R$ {product.salePrice.toFixed(2)}
                      </div>
                      {product.wholesalePrice && (
                        <div className="text-[10px] text-slate-600 tabular-nums">
                          Atacado: R$ {product.wholesalePrice.toFixed(2)} ({product.wholesaleMinQty}+)
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <span className={`text-[10px] font-semibold tabular-nums px-2 py-0.5 rounded ${
                        inStock ? 'bg-slate-100 text-slate-700' : 'bg-rose-100 text-rose-700'
                      }`}>
                        Estoque: {product.currentStock} {product.unit}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: POS Cart & Checkout Station */}
      <div className="w-full xl:w-[460px] bg-white border-t xl:border-t-0 xl:border-l border-slate-200 flex flex-col h-full shadow-lg">
        {/* Cart Header: Customer Selector */}
        <div className="p-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              Carrinho de Venda
            </span>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              {cart.reduce((a, b) => a + b.quantity, 0)} itens
            </span>
          </div>

          {/* Customer Selection Row */}
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-300">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedCustomer.id || ''}
              onChange={e => {
                const c = customers.find(cust => cust.id === e.target.value);
                if (c) {
                  setSelectedCustomer({ id: c.id, name: c.name, cpfCnpj: c.cpfCnpj });
                } else {
                  setSelectedCustomer({ name: 'Consumidor Final', cpfCnpj: '' });
                }
              }}
              className="text-xs text-slate-800 bg-transparent focus:outline-none w-full"
            >
              <option value="">Consumidor Final (Sem CPF na nota)</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.cpfCnpj})</option>
              ))}
            </select>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="text"
              value={customerDoc}
              onChange={(e) => setCustomerDoc(applyMask('cpfCnpj', e.target.value))}
              placeholder="CPF/CNPJ na nota (opcional)"
              className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-slate-300 font-mono"
            />
            <button
              type="button"
              onClick={holdCurrentSale}
              title="F6 Suspender venda"
              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            >
              Suspender
            </button>
            <button
              type="button"
              onClick={() => setShowHeld((v) => !v)}
              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900"
            >
              Espera ({heldSales.length})
            </button>
          </div>
          {showHeld && heldSales.length > 0 && (
            <div className="mt-2 max-h-28 overflow-y-auto space-y-1 rounded-lg border border-amber-200 bg-white p-2">
              {heldSales.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => restoreHeldSale(h.id)}
                  className="w-full text-left text-[11px] px-2 py-1.5 rounded hover:bg-amber-50 flex justify-between gap-2"
                >
                  <span className="font-medium text-slate-800 truncate">{h.label}</span>
                  <span className="text-slate-500 tabular-nums">{h.cart.reduce((a, b) => a + b.quantity, 0)} it</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
              <Barcode className="w-10 h-10 text-slate-300" />
              <div className="text-xs font-semibold text-slate-600">O carrinho está vazio</div>
              <div className="text-[11px]">
                Passe o leitor de código de barras ou selecione itens na grade à esquerda.
              </div>
            </div>
          ) : (
            cart.map((item, idx) => (
              <div
                key={item.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs transition-colors hover:border-slate-300"
              >
                <div className="flex-1 pr-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-600 font-mono">
                    <span>#{String(idx + 1).padStart(2, '0')}</span>
                    <span>·</span>
                    <span>{item.sku}</span>
                  </div>
                  <div className="font-semibold text-slate-900 leading-tight">
                    {item.name}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    R$ {item.unitPrice.toFixed(2)} / {item.unit}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Quantity Modifier */}
                  <div className="flex items-center border border-slate-300 rounded bg-white">
                    <button
                      onClick={() => updateItemQuantity(item.id, item.quantity - 1)}
                      className="p-1 hover:bg-slate-100 text-slate-600"
                      title="Diminuir"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-2 py-0.5 font-bold font-mono text-slate-800 text-xs tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateItemQuantity(item.id, item.quantity + 1)}
                      className="p-1 hover:bg-slate-100 text-slate-600"
                      title="Aumentar"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Subtotal */}
                  <div className="w-20 text-right font-bold text-slate-900 font-mono tabular-nums">
                    R$ {item.subtotal.toFixed(2)}
                  </div>

                  {/* Remove */}
                  <button
                    onClick={() => removeItem(item.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                    title="Remover item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Totals & Actions Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-3">
          {/* Subtotals & Discounts Breakdown */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-mono tabular-nums">R$ {rawSubtotal.toFixed(2)}</span>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <div className="flex items-center gap-1.5">
                <span>Desconto Geral (%):</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={globalDiscountPercent}
                  onChange={e => setGlobalDiscountPercent(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                  className="w-14 px-1.5 py-0.5 border border-slate-300 rounded text-center text-xs font-mono font-bold"
                />
              </div>
              <span className="font-mono text-emerald-600 tabular-nums">
                -R$ {totalDiscount.toFixed(2)}
              </span>
            </div>

            {/* Total Big Banner */}
            <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase">Total a Pagar</span>
                <div className="text-[10px] text-slate-600">Margem Bruta Estimada: {grossMargin.toFixed(1)}%</div>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                R$ {totalFinal.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={clearCart}
              disabled={cart.length === 0}
              className="py-2.5 px-3 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-lg text-xs transition-colors disabled:opacity-50"
            >
              Cancelar (F9)
            </button>
            <button
              type="button"
              data-testid="pos-checkout"
              onClick={openPaymentModal}
              disabled={cart.length === 0 || !activeSession}
              className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <span data-testid="pos-checkout-label">Fechar Venda (F8)</span>
            </button>
          </div>
        </div>
      </div>

      {/* PAYMENT MODAL */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] text-emerald-400 font-semibold uppercase">Pagamento e Emissão</div>
                <div className="text-base font-bold">Total: R$ {totalFinal.toFixed(2)}</div>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Payment Methods Grid */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Escolha o Meio de Pagamento
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedMethod('dinheiro')}
                    className={`p-3 rounded-lg border text-center font-semibold transition-all flex flex-col items-center gap-1.5 ${
                      selectedMethod === 'dinheiro'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Banknote className="w-5 h-5 text-emerald-600" />
                    <span>Dinheiro</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('pix')}
                    className={`p-3 rounded-lg border text-center font-semibold transition-all flex flex-col items-center gap-1.5 ${
                      selectedMethod === 'pix'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <QrCode className="w-5 h-5 text-teal-600" />
                    <span>Pix Dinâmico</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('debito')}
                    className={`p-3 rounded-lg border text-center font-semibold transition-all flex flex-col items-center gap-1.5 ${
                      selectedMethod === 'debito'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 text-blue-600" />
                    <span>Cartão Débito</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('credito')}
                    className={`p-3 rounded-lg border text-center font-semibold transition-all flex flex-col items-center gap-1.5 ${
                      selectedMethod === 'credito'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 text-indigo-600" />
                    <span>Cartão Crédito</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('crediario')}
                    className={`p-3 rounded-lg border text-center font-semibold transition-all flex flex-col items-center gap-1.5 col-span-2 ${
                      selectedMethod === 'crediario'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Tag className="w-5 h-5 text-amber-600" />
                    <span>Crediário / A Prazo (30 dias)</span>
                  </button>
                </div>
              </div>

              {/* Conditional Inputs per Method */}
              {selectedMethod === 'dinheiro' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Valor Recebido em Dinheiro (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={cashTendered}
                      onChange={e => setCashTendered(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900"
                    />
                  </div>
                  {parseFloat(cashTendered) >= totalFinal && (
                    <div className="flex justify-between items-center text-xs font-mono font-bold">
                      <span className="text-slate-600">Troco a devolver:</span>
                      <span className="text-emerald-700 text-sm">
                        R$ {(parseFloat(cashTendered) - totalFinal).toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {selectedMethod === 'pix' && (
                <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-center space-y-2">
                  <div className="text-xs font-bold text-teal-900">QR Code Pix Gerado Automaticamente</div>
                  <div className="bg-white p-3 rounded border border-teal-200 inline-block">
                    <QrCode className="w-24 h-24 text-teal-900 mx-auto" />
                  </div>
                  <div className="text-[11px] text-teal-700 font-mono">
                    Valor: R$ {totalFinal.toFixed(2)} · Conciliação em tempo real
                  </div>
                </div>
              )}

              {selectedMethod === 'credito' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Número de Parcelas
                  </label>
                  <select
                    value={installments}
                    onChange={e => setInstallments(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                  >
                    {[1, 2, 3, 4, 5, 6, 10, 12].map(n => (
                      <option key={n} value={n}>
                        {n}x de R$ {(totalFinal / n).toFixed(2)} sem juros
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedMethod === 'crediario' && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  <span className="font-semibold">Aviso:</span> Será gerada uma conta a receber no módulo financeiro vinculada a <strong>{selectedCustomer.name}</strong> para vencimento em 30 dias.
                </div>
              )}

              {/* Fiscal Status notice */}
              <div className="text-[11px] text-slate-500 flex items-center justify-between pt-2 border-t border-slate-200">
                <span>Status de Conexão:</span>
                <span className={`font-semibold ${isOnline ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {isOnline ? 'NFC-e Autorização SEFAZ Direta' : 'NFC-e Contingência Offline (Outbox)'}
                </span>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg"
              >
                Voltar
              </button>
              <button
                type="button"
                data-testid="pos-confirm-sale"
                onClick={handleFinalizeSale}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-sm flex items-center gap-1.5"
              >
                <CheckCircle className="w-4 h-4" />
                <span>Confirmar e Emitir Cupom</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COMPLETED SALE RECEIPT MODAL */}
      {lastCompletedSale && (
        <ThermalReceiptModal
          sale={lastCompletedSale}
          company={erpStorage.getCompanies()[0]}
          branch={branch}
          onClose={() => setLastCompletedSale(null)}
        />
      )}
    </div>
  );
};
