import React, { useEffect, useState } from 'react';
import {
  Building2,
  MapPin,
  User,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Cloud,
  Sparkles,
  Shield,
} from 'lucide-react';
import { erpStorage, MASTER_EMAIL } from '../../services/storage';
import { resetSupabaseClient } from '../../services/supabaseClient';
import type { Company, Branch, UserProfile, SupabaseConfig } from '../../types/erp';

interface Props {
  onFinished: () => void;
}

const STEPS = [
  { id: 'company', label: 'Empresa', icon: Building2, hint: 'Razão social e CNPJ' },
  { id: 'branch', label: 'Filial', icon: MapPin, hint: 'Unidade principal' },
  { id: 'master', label: 'Master', icon: User, hint: 'Administrador' },
  { id: 'cloud', label: 'Nuvem', icon: Cloud, hint: 'Supabase opcional' },
  { id: 'done', label: 'Pronto', icon: CheckCircle2, hint: 'Revisão final' },
] as const;

function onlyDigits(s: string) {
  return s.replace(/\D/g, '');
}

function formatCnpj(raw: string) {
  const d = onlyDigits(raw).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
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

  const progress = Math.round(((step + 1) / STEPS.length) * 100);

  const persist = (name: string, doc: string, forceSkipCloud: boolean) => {
    const companies = erpStorage.getCompanies();
    const c: Company = {
      ...(companies[0] || ({} as Company)),
      id: companies[0]?.id || 'comp_01',
      name,
      tradeName: tradeName.trim() || name,
      cnpj: doc,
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
        cnpj: doc || branches[0].cnpj,
      };
      erpStorage.saveBranches(branches.map((x, i) => (i === 0 ? b : x)));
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

    const doSkip = forceSkipCloud || skipCloud;
    if (!doSkip && supabaseUrl.trim() && supabaseKey.trim()) {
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

  const applyDefaultsAndFinish = () => {
    setError(null);
    const name = companyName.trim() || company0?.name || 'UbjCommerce Ltda';
    const doc = cnpj.trim() || company0?.cnpj || '18.452.923/0001-44';
    persist(name, doc, true);
  };

  const finish = () => {
    setError(null);
    if (!companyName.trim() || !cnpj.trim()) {
      setError('Informe razão social e CNPJ.');
      setStep(0);
      return;
    }
    if (onlyDigits(cnpj).length > 0 && onlyDigits(cnpj).length !== 14) {
      setError('CNPJ deve ter 14 dígitos.');
      setStep(0);
      return;
    }
    persist(companyName.trim(), cnpj.trim(), false);
  };

  const goNext = () => {
    setError(null);
    if (step === 0) {
      if (!companyName.trim() || !cnpj.trim()) {
        setError('Informe razão social e CNPJ para continuar.');
        return;
      }
      if (onlyDigits(cnpj).length !== 14) {
        setError('CNPJ incompleto (14 dígitos).');
        return;
      }
    }
    if (step === 3 && !skipCloud) {
      if (supabaseUrl.trim() || supabaseKey.trim()) {
        if (!/^https:\/\//i.test(supabaseUrl.trim())) {
          setError('URL do Supabase deve começar com https://');
          return;
        }
        if (!supabaseKey.trim()) {
          setError('Informe a anon key ou marque “continuar só local”.');
          return;
        }
      }
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA') return;
      e.preventDefault();
      if (step < STEPS.length - 1) goNext();
      else finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const StepIcon = STEPS[step].icon;

  return (
    <div
      className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4"
      data-testid="onboarding-wizard"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/10">
        <div className="bg-indigo-600 text-white px-6 py-5 relative overflow-hidden">
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,_white,_transparent_55%)]" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-indigo-100 text-xs font-medium mb-1">
                <Sparkles className="w-3.5 h-3.5" /> Configuração inicial
              </div>
              <h1 className="text-lg font-bold tracking-tight">UbjCommerce</h1>
              <p className="text-indigo-100 text-sm mt-1">
                {STEPS[step].label} · {STEPS[step].hint}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-2xl font-bold tabular-nums" data-testid="onboard-progress">
                {progress}%
              </div>
              <div className="text-[10px] text-indigo-200 uppercase tracking-wide">concluído</div>
            </div>
          </div>
          <div className="relative mt-4 h-1.5 bg-indigo-400/40 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="relative flex gap-1 mt-3">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const active = i === step;
              const done = i < step;
              return (
                <button
                  key={s.id}
                  type="button"
                  title={s.label}
                  onClick={() => i <= step && setStep(i)}
                  className={`flex-1 flex flex-col items-center gap-1 py-1 rounded-lg transition ${
                    active ? 'bg-white/15' : done ? 'opacity-90' : 'opacity-50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${done || active ? 'text-white' : 'text-indigo-200'}`} />
                  <span className="text-[9px] hidden sm:block">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-6 space-y-4 min-h-[280px]">
          {error && (
            <div
              className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
              data-testid="onboarding-error"
              role="alert"
            >
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 text-slate-800 font-semibold">
            <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <StepIcon className="w-5 h-5" />
            </span>
            <span>{STEPS[step].label}</span>
          </div>

          {step === 0 && (
            <div className="space-y-3">
              <label className="block text-xs text-slate-500">Razão social *</label>
              <input
                data-testid="onboard-company-name"
                className="w-full border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-sm outline-none transition"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex.: Minha Empresa Ltda"
                autoFocus
              />
              <label className="block text-xs text-slate-500">Nome fantasia</label>
              <input
                className="w-full border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-sm outline-none transition"
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                placeholder="Como aparece no cupom"
              />
              <label className="block text-xs text-slate-500">CNPJ *</label>
              <input
                data-testid="onboard-cnpj"
                className="w-full border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-sm font-mono outline-none transition"
                value={cnpj}
                onChange={(e) => setCnpj(formatCnpj(e.target.value))}
                placeholder="00.000.000/0000-00"
                inputMode="numeric"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-500">Cidade</label>
                  <input
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500">UF</label>
                  <input
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm uppercase outline-none focus:border-indigo-400"
                    maxLength={2}
                    value={stateUf}
                    onChange={(e) => setStateUf(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <label className="block text-xs text-slate-500">Nome da filial principal</label>
              <input
                data-testid="onboard-branch"
                className="w-full border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-sm outline-none"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                autoFocus
              />
              <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3 border border-slate-100">
                Outras filiais podem ser cadastradas depois em <strong>Empresas & Contrato</strong>.
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <label className="block text-xs text-slate-500">Nome de exibição do Master</label>
              <input
                data-testid="onboard-master-name"
                className="w-full border border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-sm outline-none"
                value={masterName}
                onChange={(e) => setMasterName(e.target.value)}
                autoFocus
              />
              <div className="flex gap-2 text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-xl p-3">
                <Shield className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  Login Master: <strong className="font-mono">{MASTER_EMAIL}</strong>
                  <br />
                  Na primeira entrada, troque a senha de bootstrap se ainda não o fez.
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 leading-relaxed">
                Opcional. Sem nuvem o PDV funciona offline. Sync multi-loja, OAuth e licença
                server-side exigem Supabase. Em produção, prefira também{' '}
                <code className="text-[10px] bg-slate-100 px-1 rounded">.env.local</code>.
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                <input
                  type="checkbox"
                  data-testid="onboard-skip-cloud"
                  checked={skipCloud}
                  onChange={(e) => setSkipCloud(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Continuar só em modo local (sem Supabase)
              </label>
              {!skipCloud && (
                <div className="space-y-2">
                  <label className="block text-xs text-slate-500">Project URL</label>
                  <input
                    data-testid="onboard-supabase-url"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono outline-none focus:border-indigo-400"
                    placeholder="https://xxxx.supabase.co"
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                  />
                  <label className="block text-xs text-slate-500">Anon / publishable key</label>
                  <input
                    data-testid="onboard-supabase-key"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono outline-none focus:border-indigo-400"
                    placeholder="eyJhbGciOi..."
                    value={supabaseKey}
                    onChange={(e) => setSupabaseKey(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-sm text-slate-700">
              <ul className="space-y-2">
                {[
                  ['Empresa', `${companyName} (${cnpj})`],
                  ['Filial', `${branchName} — ${city}/${stateUf}`],
                  ['Master', masterName],
                  [
                    'Nuvem',
                    skipCloud || !supabaseUrl
                      ? 'modo local'
                      : supabaseUrl.replace(/^https?:\/\//, '').slice(0, 48),
                  ],
                ].map(([k, v]) => (
                  <li
                    key={k}
                    className="flex justify-between gap-3 border border-slate-100 rounded-xl px-3 py-2 bg-slate-50"
                  >
                    <span className="text-slate-500 text-xs">{k}</span>
                    <span className="font-medium text-right text-xs sm:text-sm truncate">{v}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="px-6 pb-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            data-testid="onboard-back"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-sm border border-slate-200 text-slate-600 disabled:opacity-40 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar
          </button>

          <button
            type="button"
            data-testid="onboard-skip-defaults"
            onClick={applyDefaultsAndFinish}
            className="text-xs text-slate-500 hover:text-indigo-600 underline-offset-2 hover:underline order-last sm:order-none w-full sm:w-auto text-center"
          >
            Usar padrões e entrar no sistema
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              data-testid="onboard-next"
              onClick={goNext}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-sm bg-indigo-600 text-white hover:bg-indigo-500 shadow-sm ml-auto"
            >
              Continuar <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="onboard-finish"
              onClick={finish}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-sm bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm ml-auto"
            >
              Concluir <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="text-center text-[10px] text-slate-400 pb-3">Enter avança · dados ficam neste dispositivo</p>
      </div>
    </div>
  );
};
