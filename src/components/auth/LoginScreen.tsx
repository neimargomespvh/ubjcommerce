import React, { useMemo, useState } from 'react';
import { authService } from '../../services/authService';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { Lock, Mail, LogIn, Wifi, WifiOff, Shield, Eye, EyeOff } from 'lucide-react';
import heroImg from '../../assets/ubj-commerce-hero.jpg';

interface LoginScreenProps {
  onAuthenticated: () => void;
}

type OAuthProvider = 'google' | 'github' | 'azure' | 'apple';

const OAUTH_META: Record<
  OAuthProvider,
  { label: string; bg: string; icon: React.ReactNode }
> = {
  google: {
    label: 'Google',
    bg: 'bg-white text-slate-800 hover:bg-slate-100 border border-slate-200',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden>
        <path fill="#EA4335" d="M12 10.2v3.6h5.1c-.2 1.2-1.5 3.6-5.1 3.6-3.1 0-5.6-2.5-5.6-5.6S8.9 6.2 12 6.2c1.8 0 3 .7 3.7 1.4l2.5-2.4C16.7 3.7 14.6 2.8 12 2.8 6.9 2.8 2.8 6.9 2.8 12S6.9 21.2 12 21.2c5.2 0 8.6-3.6 8.6-8.7 0-.6-.1-1-.2-1.5H12z" />
        <path fill="#34A853" d="M3.9 7.4l3 2.2C7.7 7.5 9.7 6.2 12 6.2c1.8 0 3 .7 3.7 1.4l2.5-2.4C16.7 3.7 14.6 2.8 12 2.8 8.4 2.8 5.3 4.9 3.9 7.4z" opacity=".01" />
      </svg>
    ),
  },
  github: {
    label: 'GitHub',
    bg: 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-600',
    icon: (
      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.52 2.87 8.35 6.84 9.71.5.1.68-.22.68-.48 0-.24-.01-.87-.01-1.7-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.7 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.8c.85 0 1.7.12 2.5.34 1.9-1.32 2.74-1.05 2.74-1.05.55 1.4.2 2.44.1 2.7.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.8-4.57 5.06.36.32.68.95.68 1.92 0 1.38-.01 2.49-.01 2.83 0 .26.18.58.69.48A10.02 10.02 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
      </svg>
    ),
  },
  azure: {
    label: 'Microsoft',
    bg: 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-600',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden>
        <path fill="#F25022" d="M3 3h8.5v8.5H3z" />
        <path fill="#7FBA00" d="M12.5 3H21v8.5h-8.5z" />
        <path fill="#00A4EF" d="M3 12.5h8.5V21H3z" />
        <path fill="#FFB900" d="M12.5 12.5H21V21h-8.5z" />
      </svg>
    ),
  },
  apple: {
    label: 'Apple',
    bg: 'bg-black text-white hover:bg-slate-900 border border-slate-700',
    icon: (
      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path d="M16.7 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.1.8-.6 0-1.6-.7-2.7-.7-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.3 1 8.4.7 1 1.5 2.2 2.6 2.1 1 0 1.4-.7 2.7-.7s1.6.7 2.7.7c1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4-.1 0-2.2-.8-2.2-3.4zM14.4 6.5c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.6.6-1.1 1.6-1 2.6 1 .1 1.9-.5 2.6-1.2z" />
      </svg>
    ),
  },
};

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mustChange, setMustChange] = useState<null | { userId: string; current: string }>(null);
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);
  const [imgOk, setImgOk] = useState(true);
  const cloudReady = isSupabaseConfigured();
  const providers = useMemo(() => authService.getOAuthProviders(), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const st = await authService.signIn(email.trim(), password);
      if (st.profile || st.session) {
        const prof = st.profile as { mustChangePassword?: boolean; id?: string } | null;
        if (prof?.mustChangePassword && prof.id) {
          setMustChange({ userId: prof.id, current: password });
          return;
        }
        onAuthenticated();
      } else {
        setError(st.error || 'E-mail ou senha inválidos.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setOauthLoading(provider);
    try {
      const { error: err } = await authService.signInWithOAuth(provider);
      if (err) {
        setError(err);
        setOauthLoading(null);
      }
      // Redirect em andamento — não limpar loading
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
      setOauthLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:flex-row">
      <div className="relative lg:w-[56%] min-h-[38vh] lg:min-h-screen overflow-hidden bg-[#0a1628]">
        {imgOk ? (
          <img
            src={heroImg}
            alt="UbjCommerce"
            className="absolute inset-0 w-full h-full object-cover object-center"
            onError={() => setImgOk(false)}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0a1628] via-[#123] to-orange-900/40" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-slate-950/10 lg:to-slate-950" />
        <div className="absolute bottom-0 left-0 right-0 p-6 lg:p-10 text-white z-10">
          <p className="text-orange-400 font-semibold text-sm tracking-wide mb-1">UbjCommerce</p>
          <h1 className="text-2xl lg:text-3xl font-extrabold leading-tight max-w-lg">
            Mais controle. Mais vendas. <span className="text-orange-400">Mais crescimento.</span>
          </h1>
          <p className="mt-2 text-slate-300 text-sm max-w-md">
            ERP completo para loja física e virtual — PDV, estoque, financeiro, permissões e auditoria.
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 bg-slate-950">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/30">
                <svg viewBox="0 0 24 24" className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="9" cy="19" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="18" cy="19" r="1.5" fill="currentColor" stroke="none" />
                  <path d="M3 4h2l2.5 11h10l2-7H7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white tracking-tight">
                  Ubj<span className="text-orange-500">Commerce</span>
                </h2>
                <p className="text-[11px] text-slate-400">Acesso restrito · autenticação obrigatória</p>
              </div>
            </div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Entre com e-mail e senha ou use um provedor OAuth (quando a nuvem estiver configurada).
            </p>
          </div>

          {/* OAuth — só se Supabase configurado */}
          {cloudReady && providers.length > 0 && (
            <div className="mb-5 space-y-2">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
                Entrar com
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {providers.map((p) => {
                  const meta = OAUTH_META[p];
                  const busy = oauthLoading === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={!!oauthLoading || loading}
                      onClick={() => handleOAuth(p)}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold transition disabled:opacity-50 ${meta.bg}`}
                    >
                      {meta.icon}
                      {busy ? 'Redirecionando…' : meta.label}
                    </button>
                  );
                })}
              </div>
              <div className="relative py-3">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-800" />
                </div>
                <div className="relative flex justify-center text-[10px] uppercase">
                  <span className="bg-slate-950 px-2 text-slate-600">ou e-mail e senha</span>
                </div>
              </div>
            </div>
          )}

          
          {mustChange && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                if (newPass.length < 8) {
                  setError('Nova senha: mínimo 8 caracteres.');
                  return;
                }
                if (newPass !== newPass2) {
                  setError('Confirmação não confere.');
                  return;
                }
                setLoading(true);
                const r = await authService.changeLocalPassword(mustChange.userId, mustChange.current, newPass);
                setLoading(false);
                if (!r.ok) {
                  setError(r.error || 'Falha ao trocar senha');
                  return;
                }
                setMustChange(null);
                onAuthenticated();
              }}
              className="space-y-4 bg-amber-950/40 border border-amber-700/50 rounded-2xl p-6 mb-4"
            >
              <p className="text-sm text-amber-200 font-semibold">Troca de senha obrigatória</p>
              <p className="text-xs text-amber-200/80">
                A senha inicial de bootstrap deve ser substituída agora. Use uma senha forte (mín. 8 caracteres).
              </p>
              <input
                type="password"
                placeholder="Nova senha"
                data-testid="new-password"
                  value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 text-white text-sm px-3.5 py-2.5"
                required
              />
              <input
                type="password"
                placeholder="Confirmar nova senha"
                data-testid="new-password-confirm"
                  value={newPass2}
                onChange={(e) => setNewPass2(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 text-white text-sm px-3.5 py-2.5"
                required
              />
              {error && <div className="text-xs text-rose-300">{error}</div>}
              <button
                type="submit"
                data-testid="change-password-submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold"
              >
                {loading ? 'Salvando…' : 'Salvar nova senha e entrar'}
              </button>
            </form>
          )}

          {!mustChange && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-2xl"
            autoComplete="on"
          >
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              {cloudReady ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Supabase ativo · OAuth disponível</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-slate-500" />
                  <span>Modo local · OAuth requer Supabase</span>
                </>
              )}
              <Shield className="w-3.5 h-3.5 ml-auto text-slate-500" />
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> E-mail
              </span>
              <input
                type="email"
                required
                data-testid="login-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-orange-500 focus:ring-1 focus:ring-orange-500/40 text-white text-sm px-3.5 py-2.5 outline-none transition"
                autoComplete="username"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Senha
              </span>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  data-testid="login-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-orange-500 focus:ring-1 focus:ring-orange-500/40 text-white text-sm px-3.5 py-2.5 pr-10 outline-none transition"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {error && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              data-testid="login-submit"
              disabled={loading || !!oauthLoading || !email || !password}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-500 disabled:opacity-50 text-white text-sm font-bold shadow-lg shadow-orange-500/20 transition"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'Autenticando…' : 'Entrar'}
            </button>
          </form>
          )}

          <div className="mt-6 rounded-xl border border-slate-800/80 bg-slate-900/40 px-4 py-3">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Cadastro de operadores e liberação de perfis (incluindo Administrador) são feitos
              pelo Master em <strong className="text-slate-400">Usuários &amp; Permissões</strong>.
              Ações ficam na auditoria. OAuth exige provedores ativos no painel Supabase.
            </p>
          </div>

          <p className="text-center text-[10px] text-slate-600 mt-8">
            © UbjCommerce · Sistema comercial · v1.7.0
          </p>
        </div>
      </div>
    </div>
  );
};
