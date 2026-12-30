import React, { useState } from 'react';
import { CashSession, Branch, UserProfile, CashMovement } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { syncEngine, generateUUID } from '../../services/syncEngine';
import { Coins, ArrowDownLeft, ArrowUpRight, Lock, CheckCircle2, AlertTriangle, X } from 'lucide-react';

interface CashRegisterModalProps {
  branch: Branch;
  user: UserProfile;
  session: CashSession | null;
  onClose: () => void;
  onSessionUpdated: () => void;
}

type TabMode = 'summary' | 'supply' | 'bleed' | 'open' | 'close';

export const CashRegisterModal: React.FC<CashRegisterModalProps> = ({
  branch,
  user,
  session,
  onClose,
  onSessionUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<TabMode>(session ? 'summary' : 'open');
  const [amountInput, setAmountInput] = useState<string>('');
  const [reasonInput, setReasonInput] = useState<string>('');
  const [declaredCash, setDeclaredCash] = useState<string>('');
  const [notesInput, setNotesInput] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const movements = session ? erpStorage.getCashMovements(session.id) : [];

  // 1. Abertura de Caixa
  const handleOpenRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const initialAmount = parseFloat(amountInput) || 0;
    const newSession: CashSession = {
      id: generateUUID(),
      companyId: branch.companyId,
      branchId: branch.id,
      terminalId: 'TERM-01',
      terminalName: 'Caixa Balcão 01',
      operatorId: user.id,
      operatorName: user.name,
      openedAt: new Date().toISOString(),
      status: 'open',
      initialAmount,
      cashSalesTotal: 0,
      pixSalesTotal: 0,
      cardSalesTotal: 0,
      creditSalesTotal: 0,
      supplyTotal: 0,
      bleedTotal: 0,
      expectedCashTotal: initialAmount,
      notes: reasonInput || 'Abertura de caixa com fundo de troco',
    };

    erpStorage.saveCashSession(newSession);

    // Queue in Outbox
    syncEngine.queueEvent('cash_session', 'insert', newSession.id, newSession);

    onSessionUpdated();
    setActiveTab('summary');
    setFeedback('Caixa aberto com sucesso com fundo de troco inicial!');
    setTimeout(() => setFeedback(null), 3000);
  };

  // 2. Suprimento de Caixa (Entrada)
  const handleSupply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const amount = parseFloat(amountInput);
    if (!amount || amount <= 0) return;

    const mov = erpStorage.addCashMovement({
      sessionId: session.id,
      companyId: session.companyId,
      branchId: session.branchId,
      type: 'supply',
      amount,
      reason: reasonInput || 'Suprimento de troco para o caixa',
      paymentMethod: 'dinheiro',
      performedBy: user.name,
    });

    syncEngine.queueEvent('cash_movement', 'insert', mov.id, mov);

    setAmountInput('');
    setReasonInput('');
    onSessionUpdated();
    setActiveTab('summary');
    setFeedback(`Suprimento de R$ ${amount.toFixed(2)} registrado com sucesso!`);
    setTimeout(() => setFeedback(null), 3000);
  };

  // 3. Sangria de Caixa (Retirada)
  const handleBleed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const amount = parseFloat(amountInput);
    if (!amount || amount <= 0) return;

    if (amount > session.expectedCashTotal) {
      alert(`Atenção: O valor da sangria (R$ ${amount.toFixed(2)}) é maior que o saldo em dinheiro disponível em caixa (R$ ${session.expectedCashTotal.toFixed(2)})!`);
    }

    const mov = erpStorage.addCashMovement({
      sessionId: session.id,
      companyId: session.companyId,
      branchId: session.branchId,
      type: 'bleed',
      amount,
      reason: reasonInput || 'Sangria para o cofre / malote',
      paymentMethod: 'dinheiro',
      performedBy: user.name,
    });

    syncEngine.queueEvent('cash_movement', 'insert', mov.id, mov);

    setAmountInput('');
    setReasonInput('');
    onSessionUpdated();
    setActiveTab('summary');
    setFeedback(`Sangria de R$ ${amount.toFixed(2)} registrada com sucesso!`);
    setTimeout(() => setFeedback(null), 3000);
  };

  // 4. Fechamento de Caixa (Conferência Cega)
  const handleCloseRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;

    const declared = parseFloat(declaredCash) || 0;
    const difference = declared - session.expectedCashTotal; // > 0 sobra, < 0 quebra

    const updatedSession: CashSession = {
      ...session,
      status: 'closed',
      closedAt: new Date().toISOString(),
      declaredCashTotal: declared,
      difference,
      notes: notesInput || 'Fechamento normal de turno',
    };

    erpStorage.saveCashSession(updatedSession);
    syncEngine.queueEvent('cash_session', 'update', updatedSession.id, updatedSession);

    onSessionUpdated();
    setFeedback('Caixa finalizado e fechado com conferência registrada!');
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {session ? `Gestão de Caixa - ${session.terminalName}` : 'Abertura de Caixa'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {branch.name} · Operador: {user.name}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Tab switcher if session is open */}
        {session && session.status === 'open' && (
          <div className="flex border-b border-slate-200 bg-slate-100/70 p-1 mx-6 mt-4 rounded-lg">
            <button
              onClick={() => setActiveTab('summary')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'summary' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Resumo & Saldo
            </button>
            <button
              onClick={() => setActiveTab('supply')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'supply' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Suprimento (+)
            </button>
            <button
              onClick={() => setActiveTab('bleed')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'bleed' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sangria (-)
            </button>
            <button
              onClick={() => setActiveTab('close')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                activeTab === 'close' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fechar Caixa
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6">
          {/* TAB 1: Abertura (when no session is open) */}
          {(!session || session.status === 'closed') && (
            <form onSubmit={handleOpenRegister} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Nenhum caixa aberto neste terminal.</div>
                  <div>Informe o valor do fundo de troco para iniciar as vendas do dia.</div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fundo de Troco Inicial (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  placeholder="Ex: 200,00"
                  value={amountInput}
                  onChange={e => setAmountInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação de Abertura
                </label>
                <input
                  type="text"
                  placeholder="Ex: Abertura turno matutino"
                  value={reasonInput}
                  onChange={e => setReasonInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <Coins className="w-4 h-4" />
                <span>Confirmar Abertura de Caixa</span>
              </button>
            </form>
          )}

          {/* TAB 2: Resumo Geral */}
          {session && activeTab === 'summary' && (
            <div className="space-y-4">
              {/* Highlighted Cash Card */}
              <div className="bg-slate-900 text-white p-4 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400 font-medium">Saldo em Dinheiro na Gaveta</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                    R$ {session.expectedCashTotal.toFixed(2)}
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-400 space-y-0.5">
                  <div>Fundo inicial: R$ {session.initialAmount.toFixed(2)}</div>
                  <div>Aberto às: {new Date(session.openedAt).toLocaleTimeString('pt-BR')}</div>
                </div>
              </div>

              {/* Breakdown Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 text-[11px]">Vendas em Dinheiro</div>
                  <div className="font-bold font-mono text-slate-900 tabular-nums">
                    R$ {session.cashSalesTotal.toFixed(2)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 text-[11px]">Vendas em Pix</div>
                  <div className="font-bold font-mono text-slate-900 tabular-nums">
                    R$ {session.pixSalesTotal.toFixed(2)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 text-[11px]">Vendas em Cartão</div>
                  <div className="font-bold font-mono text-slate-900 tabular-nums">
                    R$ {session.cardSalesTotal.toFixed(2)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 text-[11px]">Vendas no Crediário</div>
                  <div className="font-bold font-mono text-slate-900 tabular-nums">
                    R$ {session.creditSalesTotal.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Sangria & Suprimento stats */}
              <div className="flex gap-3 text-xs">
                <div className="flex-1 p-2.5 bg-emerald-50/60 border border-emerald-200 rounded-lg flex items-center justify-between">
                  <span className="text-emerald-800 font-medium">Suprimentos:</span>
                  <span className="font-bold font-mono text-emerald-700 tabular-nums">+R$ {session.supplyTotal.toFixed(2)}</span>
                </div>
                <div className="flex-1 p-2.5 bg-rose-50/60 border border-rose-200 rounded-lg flex items-center justify-between">
                  <span className="text-rose-800 font-medium">Sangrias:</span>
                  <span className="font-bold font-mono text-rose-700 tabular-nums">-R$ {session.bleedTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Recent movements list */}
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">Movimentações deste Caixa</div>
                {movements.length === 0 ? (
                  <div className="text-xs text-slate-400 italic py-2 text-center border border-dashed rounded-lg">
                    Nenhuma sangria ou suprimento lançado nesta sessão.
                  </div>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 text-xs">
                    {movements.map(m => (
                      <div key={m.id} className="flex items-center justify-between p-2 bg-slate-50 rounded border border-slate-100">
                        <div className="flex items-center gap-2">
                          {m.type === 'supply' ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" />
                          )}
                          <span className="font-medium text-slate-800">{m.reason}</span>
                        </div>
                        <span className={`font-mono font-bold tabular-nums ${m.type === 'supply' ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {m.type === 'supply' ? '+' : '-'} R$ {m.amount.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Suprimento */}
          {session && activeTab === 'supply' && (
            <form onSubmit={handleSupply} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Valor do Suprimento (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  placeholder="0,00"
                  value={amountInput}
                  onChange={e => setAmountInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo / Justificativa *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Reforço de moedas e notas de 2 reais"
                  value={reasonInput}
                  onChange={e => setReasonInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Confirmar Suprimento (+)</span>
              </button>
            </form>
          )}

          {/* TAB 4: Sangria */}
          {session && activeTab === 'bleed' && (
            <form onSubmit={handleBleed} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Valor da Sangria (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  placeholder="0,00"
                  value={amountInput}
                  onChange={e => setAmountInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo / Destino *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Transferência de excesso de dinheiro para o cofre central"
                  value={reasonInput}
                  onChange={e => setReasonInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Confirmar Sangria (-)</span>
              </button>
            </form>
          )}

          {/* TAB 5: Fechar Caixa */}
          {session && activeTab === 'close' && (
            <form onSubmit={handleCloseRegister} className="space-y-4">
              <div className="p-3 bg-slate-100 rounded-lg text-xs text-slate-700">
                <span className="font-semibold">Conferência Cega:</span> Conte o dinheiro físico na gaveta e digite o valor real encontrado abaixo.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Valor Apurado em Gaveta (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  placeholder="0,00"
                  value={declaredCash}
                  onChange={e => setDeclaredCash(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {declaredCash && (
                  <div className="mt-2 text-xs flex justify-between font-mono">
                    <span className="text-slate-500">Esperado: R$ {session.expectedCashTotal.toFixed(2)}</span>
                    <span className={`font-bold ${
                      (parseFloat(declaredCash) - session.expectedCashTotal) >= 0 
                        ? 'text-emerald-600' 
                        : 'text-rose-600'
                    }`}>
                      Diferença: {(parseFloat(declaredCash) - session.expectedCashTotal) >= 0 ? '+' : ''}
                      R$ {(parseFloat(declaredCash) - session.expectedCashTotal).toFixed(2)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações de Fechamento
                </label>
                <input
                  type="text"
                  placeholder="Ex: Turno encerrado sem divergências"
                  value={notesInput}
                  onChange={e => setNotesInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-800"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>Encerrar e Fechar Caixa</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
