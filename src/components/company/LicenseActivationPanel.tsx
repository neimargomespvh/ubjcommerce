import React, { useState } from 'react';
import { KeyRound, CheckCircle2, Loader2 } from 'lucide-react';
import type { UserProfile } from '../../types/erp';
import { activateProductKey, formatBr, generateProductKey } from '../../services/licenseService';
import { erpStorage } from '../../services/storage';

interface Props {
  companyId: string;
  currentUser: UserProfile;
  onActivated: () => void;
  /** Mostra gerador de chave demo (só Master em DEV / suporte) */
  allowGenerateDemo?: boolean;
}

export const LicenseActivationPanel: React.FC<Props> = ({
  companyId,
  currentUser,
  onActivated,
  allowGenerateDemo = false,
}) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoKey, setDemoKey] = useState<string | null>(null);

  const handleActivate = async () => {
    setError(null);
    setOkMsg(null);
    setLoading(true);
    try {
      const r = await activateProductKey(key, companyId, currentUser);
      setOkMsg(`Licença ativa até ${formatBr(r.endDate)} (plano ${r.plan}).`);
      setKey('');
      onActivated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleGenDemo = async () => {
    setError(null);
    try {
      const c = erpStorage.getCompanyById(companyId);
      if (!c) throw new Error('Empresa não encontrada');
      const k = await generateProductKey(c.cnpj, '1Y');
      setDemoKey(k);
      setKey(k);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div
      data-testid="license-activation-panel"
      className="text-left space-y-3 bg-slate-950/60 rounded-xl border border-slate-800 p-4"
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
        <KeyRound className="w-4 h-4" />
        Ativar com chave de produto
      </div>
      <p className="text-[11px] text-slate-400 leading-relaxed">
        Informe a chave recebida na compra (formato{' '}
        <span className="font-mono text-slate-300">UBJ-1Y-AAAAMMDD-XXXXXXXX</span>). A chave é
        vinculada ao CNPJ desta empresa.
      </p>
      <label className="block text-xs text-slate-400">
        Chave de produto
        <input
          data-testid="license-product-key"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="UBJ-1Y-20261230-ABCD1234"
          className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 text-white px-3 py-2 text-sm font-mono tracking-wide uppercase"
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase())}
        />
      </label>
      {error && (
        <p className="text-xs text-rose-400" data-testid="license-activation-error" role="alert">
          {error}
        </p>
      )}
      {okMsg && (
        <p className="text-xs text-emerald-400 flex items-center gap-1.5" data-testid="license-activation-ok">
          <CheckCircle2 className="w-3.5 h-3.5" /> {okMsg}
        </p>
      )}
      <button
        type="button"
        data-testid="license-activate-submit"
        disabled={loading || key.trim().length < 12}
        onClick={() => void handleActivate()}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
        {loading ? 'Validando…' : 'Ativar licença'}
      </button>
      {allowGenerateDemo && currentUser.role === 'owner' && (
        <div className="pt-2 border-t border-slate-800">
          <button
            type="button"
            data-testid="license-gen-demo-key"
            onClick={() => void handleGenDemo()}
            className="text-[11px] text-slate-500 hover:text-indigo-400 underline-offset-2 hover:underline"
          >
            Gerar chave demo 1 ano (CNPJ atual)
          </button>
          {demoKey && (
            <p className="mt-1 text-[10px] font-mono text-slate-400 break-all" data-testid="license-demo-key">
              {demoKey}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
