import React, { useState } from 'react';
import type { UserProfile } from '../../types/erp';
import type { LicenseStatus } from '../../services/licenseService';
import { formatBr, renewContract } from '../../services/licenseService';
import { ShieldOff, Unlock, LogOut } from 'lucide-react';
import { LicenseActivationPanel } from './LicenseActivationPanel';

interface Props {
  status: LicenseStatus;
  currentUser: UserProfile;
  onRenewed: () => void;
  onLogout: () => void;
}

export const LicenseBlockScreen: React.FC<Props> = ({
  status,
  currentUser,
  onRenewed,
  onLogout,
}) => {
  const isMaster = currentUser.role === 'owner';
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    return d.toISOString().slice(0, 10);
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleUnlock = () => {
    if (!isMaster) return;
    setLoading(true);
    setError(null);
    try {
      renewContract(status.company.id, endDate, currentUser, 'Liberação após bloqueio');
      onRenewed();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-testid="license-block-screen" className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center mb-5">
          <ShieldOff className="w-7 h-7 text-rose-400" />
        </div>
        <h1 data-testid="license-block-title" className="text-xl font-bold text-white mb-2">Acesso bloqueado</h1>
        <p className="text-sm text-slate-400 leading-relaxed mb-1">{status.message}</p>
        {status.endDate && (
          <p className="text-xs text-slate-500 mb-6">
            Empresa: <strong className="text-slate-300">{status.company.name}</strong>
            {' · '}Vencimento: {formatBr(status.endDate)}
          </p>
        )}

        {isMaster ? (
          <div className="text-left space-y-3 bg-slate-950/60 rounded-xl border border-slate-800 p-4 mb-4">
            <p className="text-xs text-orange-400 font-semibold">Master — liberar acesso</p>
            <label className="block text-xs text-slate-400">
              Nova data de vencimento
              <input
                type="date"
                data-testid="license-renew-date"
                className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 text-white px-3 py-2 text-sm"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <button
              type="button"
              data-testid="license-renew-submit"
              disabled={loading}
              onClick={handleUnlock}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold"
            >
              <Unlock className="w-4 h-4" />
              {loading ? 'Liberando…' : 'Renovar e desbloquear'}
            </button>
            <div className="pt-2">
              <LicenseActivationPanel
                companyId={status.company.id}
                currentUser={currentUser}
                onActivated={onRenewed}
                allowGenerateDemo={import.meta.env.DEV}
              />
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 mb-6">
            Solicite ao Administrador Master a renovação do contrato de uso do software.
          </p>
        )}

        <button
          type="button"
          data-testid="license-logout"
          onClick={onLogout}
          className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-slate-300"
        >
          <LogOut className="w-3.5 h-3.5" /> Sair
        </button>
      </div>
    </div>
  );
};
