import React, { useState } from 'react';
import { Building2, MapPin, User, CheckCircle2, ArrowRight, ArrowLeft, Cloud, SkipForward } from 'lucide-react';
import { erpStorage, MASTER_EMAIL } from '../../services/storage';
import { resetSupabaseClient } from '../../services/supabaseClient';
import type { Company, Branch, UserProfile, SupabaseConfig } from '../../types/erp';

interface Props {
  onFinished: () => void;
}

export const OnboardingWizard: React.FC<Props> = ({ onFinished }) => {
  const [step, setStep] = useState(0);
  const company0 = erpStorage.getCompanies()[0];
  const branch0 = erpStorage.getBranches()[0];
  const existingCloud = erpStorage.getSupabaseConfig();
  const [companyName, setCompanyName] = useState(company0?.name || '');
  const [tradeName, setTradeName] = useState(company0?.tradeName || '');
  const [cnpj, setCnpj] = useState(company0?.cnpj || '');
  const [city, setCity] = useState(company0?.address?.city || '');
  const [stateUf, setStateUf] = useState(company0?.address?.state || 'RO');
  const [branchName, setBranchName] = useState(branch0?.name || 'Matriz');
  const [masterName, setMasterName] = useState('Master Admin');
  const [supabaseUrl, setSupabaseUrl] = useState(existingCloud?.projectUrl || '');
  const [supabaseKey, setSupabaseKey] = useState(existingCloud?.publishableKey || '');
  const [skipCloud, setSkipCloud] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const steps = ['Empresa', 'Filial', 'Master', 'Nuvem', 'Concluir'];

  const finish = () => {
    setError(null);
    if (!companyName.trim() || !cnpj.trim()) {
      setError('Informe razão social e CNPJ.');
      setStep(0);
      return;
    }
    const companies = erpStorage.getCompanies();
    const c: Company = {
      ...(companies[0] || ({} as Company)),
      id: companies[0]?.id || 'comp_01',
      name: companyName.trim(),
      tradeName: tradeName.trim() || companyName.trim(),
      cnpj: cnpj.trim(),
      address: {
        ...(companies[0]?.address || {
          street: '',
          number: '',
          neighborhood: '',
          city: '',
          state: '',
          zipCode: '',
        }),
        city: city.trim() || 'Porto Velho',
        state: stateUf.trim().toUpperCase().slice(0, 2) || 'RO',
      },
    };
    erpStorage.saveCompany(c);

    const branches = erpStorage.getBranches();
    if (branches[0]) {
      const b: Branch = {
        ...branches[0],
        name: branchName.trim() || branches[0].name,
        city: city.trim() || branches[0].city,
        state: stateUf.trim().toUpperCase().slice(0, 2) || branches[0].state,
        cnpj: cnpj.trim() || branches[0].cnpj,
      };
      const list = branches.map((x, i) => (i === 0 ? b : x));
      erpStorage.saveBranches(list);
      erpStorage.setCurrentBranch(b);
    }

    const users = erpStorage.getUsers();
    const master = users.find((u) => u.role === 'owner') || users[0];
    if (master) {
      const updated: UserProfile = {
        ...master,
        name: masterName.trim() || master.name,
        email: MASTER_EMAIL,
      };
      erpStorage.saveUser(updated);
    }

    if (!skipCloud && supabaseUrl.trim() && supabaseKey.trim()) {
      const cfg: SupabaseConfig = {
        projectUrl: supabaseUrl.trim().replace(/\/$/, ''),
        publishableKey: supabaseKey.trim(),
        isConnected: true,
        lastTestedAt: new Date().toISOString(),
      };
      erpStorage.saveSupabaseConfig(cfg);
      resetSupabaseClient();
    }

    erpStorage.setOnboardingDone();
    onFinished();
  };

  const goNext = () => {
    setError(null);
    if (step === 0 && (!companyName.trim() || !cnpj.trim())) {
      setError('Informe razão social e CNPJ.');
      return;
    }
    if (step === 3 && !skipCloud) {
      if (supabaseUrl.trim() || supabaseKey.trim()) {
        if (!supabaseUrl.startsWith('http')) {
          setError('URL do Supabase deve começar com https://');
          return;
        }
        if (!supabaseKey.trim()) {
          setError('Informe a anon key ou marque “continuar só local”.');
          return;
        }
      }
    }
    setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4" data-testid="onboarding-wizard">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl overflow-hidden">
        <div className="bg-indigo-600 text-white px-6 py-4">
          <h1 className="text-lg font-bold">Configuração inicial — UbjCommerce</h1>
          <p className="text-indigo-100 text-sm mt-1">
            Passo {step + 1} de {steps.length}: {steps[step]}
          </p>
          <div className="flex gap-1 mt-3">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1 flex-1 rounded ${i <= step ? 'bg-white' : 'bg-indigo-400/40'}`}
              />
            ))}
          </div>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2" data-testid="onboarding-error">
              {error}
            </div>
          )}

          {step === 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <Building2 className="w-5 h-5 text-indigo-600" /> Empresa
              </div>
              <label className="block text-xs text-slate-500">Razão social</label>
              <input data-testid="onboard-company-name" className="w-full border rounded-lg px-3 py-2 text-sm" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              <label className="block text-xs text-slate-500">Nome fantasia</label>
              <input className="w-full border rounded-lg px-3 py-2 text-sm" value={tradeName} onChange={(e) => setTradeName(e.target.value)} />
              <label className="block text-xs text-slate-500">CNPJ</label>
              <input data-testid="onboard-cnpj" className="w-full border rounded-lg px-3 py-2 text-sm" value={cnpj} onChange={(e) => setCnpj(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-500">Cidade</label>
                  <input className="w-full border rounded-lg px-3 py-2 text-sm" value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-slate-500">UF</label>
                  <input className="w-full border rounded-lg px-3 py-2 text-sm uppercase" maxLength={2} value={stateUf} onChange={(e) => setStateUf(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <MapPin className="w-5 h-5 text-indigo-600" /> Filial principal
              </div>
              <label className="block text-xs text-slate-500">Nome da filial</label>
              <input data-testid="onboard-branch" className="w-full border rounded-lg px-3 py-2 text-sm" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
              <p className="text-xs text-slate-500">Outras filiais podem ser cadastradas depois.</p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <User className="w-5 h-5 text-indigo-600" /> Administrador Master
              </div>
              <label className="block text-xs text-slate-500">Nome de exibição</label>
              <input data-testid="onboard-master-name" className="w-full border rounded-lg px-3 py-2 text-sm" value={masterName} onChange={(e) => setMasterName(e.target.value)} />
              <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
                Login Master: <strong>{MASTER_EMAIL}</strong>
                <br />
                Troque a senha inicial no primeiro acesso se ainda não o fez.
              </p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <Cloud className="w-5 h-5 text-indigo-600" /> Supabase (nuvem)
              </div>
              <p className="text-xs text-slate-500">
                Opcional agora. Sem nuvem o PDV funciona offline; sync e licença server-side exigem Supabase.
                Preferível usar também <code className="text-[10px] bg-slate-100 px-1 rounded">.env.local</code> em produção.
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="onboard-skip-cloud"
                  checked={skipCloud}
                  onChange={(e) => setSkipCloud(e.target.checked)}
                />
                Continuar só em modo local (sem Supabase)
              </label>
              {!skipCloud && (
                <>
                  <label className="block text-xs text-slate-500">Project URL</label>
                  <input
                    data-testid="onboard-supabase-url"
                    className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                    placeholder="https://xxxx.supabase.co"
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                  />
                  <label className="block text-xs text-slate-500">Anon / publishable key</label>
                  <input
                    data-testid="onboard-supabase-key"
                    className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                    placeholder="eyJhbGciOi..."
                    value={supabaseKey}
                    onChange={(e) => setSupabaseKey(e.target.value)}
                  />
                </>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-sm text-slate-700">
              <div className="flex items-center gap-2 font-semibold text-emerald-700">
                <CheckCircle2 className="w-5 h-5" /> Pronto para usar
              </div>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  Empresa: <strong>{companyName}</strong> ({cnpj})
                </li>
                <li>
                  Filial: <strong>{branchName}</strong> — {city}/{stateUf}
                </li>
                <li>
                  Master: <strong>{masterName}</strong>
                </li>
                <li>
                  Nuvem:{' '}
                  <strong>
                    {skipCloud || !supabaseUrl
                      ? 'modo local'
                      : supabaseUrl.replace(/^https?:\/\//, '').slice(0, 40)}
                  </strong>
                </li>
              </ul>
            </div>
          )}
        </div>

        <div className="px-6 pb-6 flex justify-between gap-2">
          <button
            type="button"
            data-testid="onboard-back"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-lg text-sm border border-slate-200 text-slate-600 disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>
          {step < 4 ? (
            <button
              type="button"
              data-testid="onboard-next"
              onClick={goNext}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg text-sm bg-indigo-600 text-white hover:bg-indigo-500"
            >
              Continuar <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="onboard-finish"
              onClick={finish}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg text-sm bg-emerald-600 text-white hover:bg-emerald-500"
            >
              Concluir <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
