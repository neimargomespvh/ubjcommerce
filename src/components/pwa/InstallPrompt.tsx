import React, { useEffect, useState } from 'react';
import { Download, X, RefreshCw } from 'lucide-react';
import { onPwaStateChange, promptPwaInstall, type PwaInstallState } from '../../pwa';

export const InstallPrompt: React.FC = () => {
  const [state, setState] = useState<PwaInstallState>({
    canInstall: false,
    isStandalone: false,
    updateAvailable: false,
  });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    return onPwaStateChange(setState);
  }, []);

  if (state.isStandalone) return null;
  if (dismissed && !state.updateAvailable) return null;
  if (!state.canInstall && !state.updateAvailable) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm">
      <div className="bg-slate-900 text-white rounded-xl shadow-2xl border border-white/10 p-4 flex gap-3 items-start">
        <div className="flex-1 space-y-1">
          <p className="text-sm font-semibold">
            {state.updateAvailable ? 'Atualização disponível' : 'Instalar aplicativo'}
          </p>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {state.updateAvailable
              ? 'Uma nova versão do ERP está pronta. Recarregue para atualizar o cache offline.'
              : 'Instale o Comércio ERP na área de trabalho ou tela inicial para uso rápido no PDV.'}
          </p>
          <div className="flex gap-2 pt-2">
            {state.updateAvailable ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Recarregar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void promptPwaInstall()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Instalar
              </button>
            )}
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/10"
            >
              Agora não
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="p-1 rounded-md hover:bg-white/10 text-slate-400"
          aria-label="Fechar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
