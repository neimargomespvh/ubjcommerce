import React from 'react';
import { Sale, Company, Branch } from '../../types/erp';
import { Printer, X, CheckCircle, ShieldCheck } from 'lucide-react';

interface ThermalReceiptModalProps {
  sale: Sale;
  company: Company;
  branch: Branch;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  sale,
  company,
  branch,
  onClose,
}) => {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-slate-700" />
            <h3 className="font-semibold text-slate-900 text-sm">Comprovante de Venda / NFC-e</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Receipt Body (80mm styling) */}
        <div className="p-6 overflow-y-auto flex-1 font-mono text-xs bg-slate-100 flex justify-center">
          <div 
            id="thermal-receipt" 
            className="w-full max-w-[320px] bg-white p-5 border border-slate-300 shadow-sm text-slate-900 leading-tight space-y-3"
          >
            {/* Store Header */}
            <div className="text-center space-y-1 pb-2 border-b border-dashed border-slate-400">
              <div className="font-bold text-sm tracking-wide">{company.tradeName}</div>
              <div className="text-[10px] text-slate-600">{company.name}</div>
              <div className="text-[10px] text-slate-600">CNPJ: {branch.cnpj} · IE: {company.stateRegistration}</div>
              <div className="text-[10px] text-slate-600">{branch.address}</div>
              <div className="text-[10px] text-slate-600">Tel: {branch.phone}</div>
            </div>

            {/* Document Title */}
            <div className="text-center py-1 border-b border-dashed border-slate-400">
              <div className="font-bold text-[11px]">
                {sale.fiscalStatus === 'emitida' && sale.fiscalKey
                  ? 'DOCUMENTO AUXILIAR DA NFC-e (AUTORIZADA)'
                  : 'DOCUMENTO SEM VALOR FISCAL — NFC-e NÃO AUTORIZADA'}
              </div>
              {sale.fiscalQrcodeUrl && sale.fiscalStatus === 'emitida' && (
                <div className="text-[9px] mt-1 break-all text-slate-600">QR: {sale.fiscalQrcodeUrl}</div>
              )}
              {sale.fiscalProtocol && (
                <div className="text-[9px] text-slate-600">Protocolo: {sale.fiscalProtocol}</div>
              )}
              <div className="text-[10px] text-slate-600">Nota Fiscal de Consumidor Eletrônica</div>
              {sale.fiscalStatus === 'contingencia_offline' && (
                <div className="text-[10px] font-bold text-amber-700 mt-1 uppercase">
                  EMITIDA EM CONTINGÊNCIA OFFLINE
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="space-y-1 py-1 border-b border-dashed border-slate-400 text-[10px]">
              <div className="flex justify-between font-bold text-slate-700 pb-1">
                <span>ITEM CÓD DESCRIÇÃO</span>
                <span>TOTAL</span>
              </div>
              {sale.items.map((item, idx) => (
                <div key={item.id} className="space-y-0.5">
                  <div className="font-semibold text-slate-800">
                    {String(idx + 1).padStart(3, '0')} {item.sku} - {item.name}
                  </div>
                  <div className="flex justify-between text-slate-600 pl-2">
                    <span>
                      {item.quantity.toFixed(2)} {item.unit} x R$ {item.unitPrice.toFixed(2)}
                      {item.discount > 0 && ` (-R$ ${item.discount.toFixed(2)})`}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      R$ {item.subtotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals & Payments */}
            <div className="space-y-1 py-1 border-b border-dashed border-slate-400 text-[11px]">
              <div className="flex justify-between text-slate-700">
                <span>Qtd. Total de Itens:</span>
                <span className="font-semibold tabular-nums">{sale.items.reduce((acc, i) => acc + i.quantity, 0)}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>Subtotal:</span>
                <span className="tabular-nums">R$ {sale.subtotal.toFixed(2)}</span>
              </div>
              {sale.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Desconto:</span>
                  <span className="tabular-nums">-R$ {sale.discountTotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-xs text-slate-900 pt-1 border-t border-slate-200">
                <span>VALOR TOTAL:</span>
                <span className="text-sm tabular-nums">R$ {sale.total.toFixed(2)}</span>
              </div>
            </div>

            {/* Payments breakdown */}
            <div className="space-y-1 py-1 border-b border-dashed border-slate-400 text-[10px]">
              <div className="font-bold text-slate-700">FORMA DE PAGAMENTO</div>
              {sale.payments.map((p, idx) => (
                <div key={idx} className="flex justify-between text-slate-800">
                  <span className="uppercase">{p.method} {p.installments && p.installments > 1 ? `(${p.installments}x)` : ''}</span>
                  <span className="font-semibold tabular-nums">R$ {p.amount.toFixed(2)}</span>
                </div>
              ))}
              {sale.payments[0]?.changeAmount && sale.payments[0].changeAmount > 0 ? (
                <div className="flex justify-between text-slate-600 pl-2">
                  <span>Troco:</span>
                  <span className="tabular-nums">R$ {sale.payments[0].changeAmount.toFixed(2)}</span>
                </div>
              ) : null}
            </div>

            {/* Customer & Taxes breakdown */}
            <div className="space-y-1 py-1 border-b border-dashed border-slate-400 text-[9px] text-slate-600">
              <div>
                CONSUMIDOR: {sale.customer?.name || 'CONSUMIDOR FINAL NÃO IDENTIFICADO'}
              </div>
              {sale.customer?.cpfCnpj && (
                <div>CPF/CNPJ: {sale.customer.cpfCnpj}</div>
              )}
              <div className="pt-1">
                Tributos Totais Incidentes (Lei Federal 12.741/2012): R$ {(sale.total * 0.134).toFixed(2)} (13.41%)
              </div>
            </div>

            {/* Fiscal 44 Digit Key & QR Code Simulation */}
            <div className="text-center pt-2 space-y-1.5 text-[9px]">
              <div className="font-bold text-slate-700">CHAVE DE ACESSO NFC-E</div>
              <div className="break-all font-mono text-[8px] bg-slate-50 p-1 border border-slate-200 text-slate-800">
                {sale.fiscalKey || '— não autorizada —'}
              </div>
              <div className="text-[9px] text-slate-500">
                Protocolo de Autorização: 311260009841294 {new Date(sale.createdAt).toLocaleDateString('pt-BR')} {new Date(sale.createdAt).toLocaleTimeString('pt-BR')}
              </div>
              <div className="pt-1 text-[8px] text-slate-400">
                Código Venda: {sale.code} · PDV: {sale.terminalId} · Operador: {sale.sellerName}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between">
          <div className="text-xs text-slate-500">
            Formato: <span className="font-medium text-slate-800">Térmico 80mm ESC/POS</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Fechar
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Comprovante</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
