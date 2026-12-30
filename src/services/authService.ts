/**
 * Autenticação híbrida:
 * 1) Supabase Auth (email/senha + OAuth) quando configurado
 * 2) Modo local offline: login por e-mail + senha dos usuários cadastrados pelo Master
 */
import type { Session, User } from '@supabase/supabase-js';
import type { Role, UserProfile } from '../types/erp';
import { getSupabase, isSupabaseConfigured, resetSupabaseClient } from './supabaseClient';
import { erpStorage } from './storage';
import { audit } from './auditLogger';


function stripPin(u: UserProfile): UserProfile {
  const { pin: _p, ...rest } = u as UserProfile & { pin?: string };
  return { ...rest, pin: undefined };
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // fallback não criptográfico (ambiente sem subtle)
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return 'fb_' + Math.abs(h).toString(16);
}

const PIN_HASH_PREFIX = 'h1:';
const PIN_PEPPER = 'ubj-commerce-v1';

/** Hash de senha/PIN local (não é Argon2 — use Supabase Auth em produção cloud). */
export async function hashPin(userId: string, plain: string): Promise<string> {
  const digest = await sha256Hex(`${PIN_PEPPER}|${userId}|${plain}`);
  return PIN_HASH_PREFIX + digest;
}

export function isHashedPin(stored: string | undefined | null): boolean {
  return Boolean(stored && stored.startsWith(PIN_HASH_PREFIX));
}

/** Compara senha digitada com valor armazenado (hash h1: ou legado em texto). */
export async function pinMatches(
  userId: string,
  stored: string | undefined | null,
  plain: string
): Promise<boolean> {
  if (!stored || !plain) return false;
  if (isHashedPin(stored)) {
    const expected = await hashPin(userId, plain);
    return stored === expected;
  }
  // Legado / bootstrap em texto claro
  return stored === plain;
}

function sessionTokenFor(userId: string, pin: string, issuedAt: number): string {
  // token determinístico amarrado ao PIN atual — muda a senha invalida sessões antigas
  let h = 0;
  const s = userId + '|' + pin + '|' + String(issuedAt);
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return 'st_' + Math.abs(h).toString(16) + '_' + issuedAt.toString(36);
}

function persistLocalSession(user: UserProfile): void {
  const issuedAt = Date.now();
  const token = sessionTokenFor(user.id, user.pin || '', issuedAt);
  sessionStorage.setItem(
    'erp_local_session',
    JSON.stringify({ userId: user.id, token, issuedAt })
  );
  // Remove apenas a sessão legada insegura — NÃO apagar erp_local_session
  sessionStorage.removeItem('erp_demo_session');
}

export type AuthMode = 'supabase' | 'demo' | 'none';

export interface AuthState {
  mode: AuthMode;
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
}

type Listener = (state: AuthState) => void;

const listeners = new Set<Listener>();

let state: AuthState = {
  mode: 'none',
  session: null,
  user: null,
  profile: null,
  loading: true,
  error: null,
};

function emit() {
  listeners.forEach((fn) => fn({ ...state }));
}

function setState(partial: Partial<AuthState>) {
  state = { ...state, ...partial };
  emit();
}

function mapProfileFromRow(row: Record<string, unknown>, fallbackEmail: string): UserProfile {
  return {
    id: String(row.id ?? ''),
    name: String(row.full_name ?? row.name ?? fallbackEmail),
    email: fallbackEmail,
    role: (row.role as Role) || 'cashier',
    companyId: String(row.company_id ?? erpStorage.getCurrentBranch().companyId),
    branchId: String(row.branch_id ?? erpStorage.getCurrentBranch().id),
    pin: undefined,
  };
}

async function loadProfileFromSupabase(user: User): Promise<UserProfile | null> {
  const client = getSupabase();
  if (!client) return null;

  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.warn('[auth] profiles:', error.message);
  }

  if (data) {
    return mapProfileFromRow(data as Record<string, unknown>, user.email || '');
  }

  // Cria profile mínimo se não existir (primeiro login)
  const local = erpStorage.getUsers().find((u) => u.email === user.email);
  const insert = {
    id: user.id,
    full_name: local?.name || user.email || 'Usuário',
    role: local?.role || 'owner',
    company_id: local?.companyId || null,
    branch_id: local?.branchId || null,
    is_active: true,
  };

  const { data: created, error: insertError } = await client
    .from('profiles')
    .upsert(insert)
    .select('*')
    .maybeSingle();

  if (insertError) {
    console.warn('[auth] create profile:', insertError.message);
    // Fallback local
    return (
      local || {
        id: user.id,
        name: user.email || 'Usuário',
        email: user.email || '',
        role: 'owner',
        companyId: erpStorage.getCurrentBranch().companyId,
        branchId: erpStorage.getCurrentBranch().id,
      }
    );
  }

  return mapProfileFromRow((created || insert) as Record<string, unknown>, user.email || '');
}

function applyLocalProfile(profile: UserProfile) {
  erpStorage.setCurrentUser(profile);
  const branches = erpStorage.getBranches();
  const branch = branches.find((b) => b.id === profile.branchId) || branches[0];
  if (branch) erpStorage.setCurrentBranch(branch);
}

export const authService = {
  getState(): AuthState {
    return { ...state };
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener({ ...state });
    return () => listeners.delete(listener);
  },

  /** Inicializa sessão (Supabase ou demo restaurado) */
  async init(): Promise<AuthState> {
    setState({ loading: true, error: null });
    await erpStorage.ready();

    // Sessão local: apenas userId + token de sessão (NÃO grava PIN/perfil completo)
    const sessRaw = sessionStorage.getItem('erp_local_session');
    if (sessRaw) {
      try {
        const sess = JSON.parse(sessRaw) as { userId: string; token: string; issuedAt: number };
        const users = erpStorage.getUsers();
        const stillValid = users.find((u) => u.id === sess.userId && u.isActive !== false);
        const expected = stillValid
          ? sessionTokenFor(stillValid.id, stillValid.pin || '', sess.issuedAt)
          : '';
        if (stillValid && sess.token && sess.token === expected) {
          const safe = stripPin(stillValid);
          applyLocalProfile(stillValid);
          setState({
            mode: 'demo',
            session: null,
            user: null,
            profile: safe,
            loading: false,
            error: null,
          });
          return authService.getState();
        }
        sessionStorage.removeItem('erp_local_session');
        sessionStorage.removeItem('erp_demo_session');
      } catch {
        sessionStorage.removeItem('erp_local_session');
        sessionStorage.removeItem('erp_demo_session');
      }
    }
    // Limpa sessão legada insegura
    sessionStorage.removeItem('erp_demo_session');
    sessionStorage.removeItem('erp_local_session');

    if (!isSupabaseConfigured()) {
      setState({ mode: 'none', loading: false, profile: null, session: null, user: null });
      return authService.getState();
    }

    const client = getSupabase();
    if (!client) {
      setState({ mode: 'none', loading: false });
      return authService.getState();
    }

    try {
      const { data } = await client.auth.getSession();
      if (data.session?.user) {
        const profile = await loadProfileFromSupabase(data.session.user);
        if (profile) applyLocalProfile(profile);
        setState({
          mode: 'supabase',
          session: data.session,
          user: data.session.user,
          profile,
          loading: false,
          error: null,
        });
      } else {
        setState({ mode: 'none', session: null, user: null, profile: null, loading: false });
      }

      client.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_OUT') {
          sessionStorage.removeItem('erp_demo_session');
          sessionStorage.removeItem('erp_local_session');
          setState({ mode: 'none', session: null, user: null, profile: null, loading: false });
          return;
        }
        if (session?.user) {
          const profile = await loadProfileFromSupabase(session.user);
          if (profile) applyLocalProfile(profile);
          setState({
            mode: 'supabase',
            session,
            user: session.user,
            profile,
            loading: false,
            error: null,
          });
        }
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setState({ loading: false, error: msg, mode: 'none' });
    }

    return authService.getState();
  },

  /**
   * Login Supabase (email/senha).
   * Se Supabase não estiver configurado, tenta modo demo (email + PIN).
   */
  async signIn(email: string, passwordOrPin: string): Promise<AuthState> {
    setState({ loading: true, error: null });
    const normalized = email.trim().toLowerCase();

    if (isSupabaseConfigured()) {
      const client = getSupabase();
      if (!client) {
        setState({ loading: false, error: 'Cliente Supabase indisponível' });
        return authService.getState();
      }

      const { data, error } = await client.auth.signInWithPassword({
        email: normalized,
        password: passwordOrPin,
      });

      if (error) {
        // Fallback demo se senha parecer PIN e usuário local existir
        const demo = await this.tryDemoLogin(normalized, passwordOrPin);
        if (demo) return demo;

        setState({ loading: false, error: error.message });
        return authService.getState();
      }

      const profile = data.user ? await loadProfileFromSupabase(data.user) : null;
      if (profile) applyLocalProfile(profile);
      audit.loginSuccess(normalized, 'supabase');
      setState({
        mode: 'supabase',
        session: data.session,
        user: data.user,
        profile,
        loading: false,
        error: null,
      });
      return authService.getState();
    }

    // Apenas demo
    const demo = await this.tryDemoLogin(normalized, passwordOrPin);
    if (demo) return demo;

    audit.loginFailed(normalized, 'credenciais inválidas');
    setState({
      loading: false,
      error:
        'Credenciais inválidas. Use o e-mail e a senha cadastrados pelo Administrador Master. Cadastro público desabilitado.',
    });
    return authService.getState();
  },

  async tryDemoLogin(email: string, pin: string): Promise<AuthState | null> {
    await erpStorage.ready();
    const users = erpStorage.getUsers();
    let match: UserProfile | undefined;
    for (const u of users) {
      if (u.email.toLowerCase() !== email) continue;
      if (await pinMatches(u.id, u.pin, pin)) {
        match = u;
        break;
      }
    }
    if (!match) return null;
    if (match.isActive === false) {
      audit.loginFailed(email, 'usuário inativo');
      setState({
        loading: false,
        error: 'Usuário inativo. Contate o administrador.',
        mode: 'none',
        profile: null,
      });
      return authService.getState();
    }

    // Migra PIN legado (texto) para hash no próximo login bem-sucedido
    if (match.pin && !isHashedPin(match.pin)) {
      try {
        const hashed = await hashPin(match.id, pin);
        erpStorage.setUserPin(match.id, hashed, { alreadyHashed: true });
        // preserva mustChangePassword se ainda for obrigatório
        const refreshed = erpStorage.getUsers().find((x) => x.id === match!.id);
        if (refreshed) {
          if (match.mustChangePassword) {
            erpStorage.saveUser({ ...refreshed, mustChangePassword: true });
            match = { ...refreshed, mustChangePassword: true, pin: hashed };
          } else {
            match = { ...refreshed, pin: hashed };
          }
        }
      } catch (e) {
        console.warn('[auth] migração de hash de PIN falhou:', e);
      }
    }

    applyLocalProfile(match);
    persistLocalSession(match);
    audit.loginSuccess(match.email, 'demo');
    setState({
      mode: 'demo',
      session: null,
      user: null,
      profile: stripPin(match),
      loading: false,
      error: null,
    });
    return authService.getState();
  },

  /**
   * Cadastro público DESABILITADO para uso comercial.
   * Novos usuários devem ser criados pelo Master em Usuários & Permissões
   * (e no painel Supabase Auth, se usar nuvem).
   */
  async signUp(_email: string, _password: string, _fullName: string): Promise<AuthState> {
    setState({
      loading: false,
      error:
        'Cadastro público desabilitado. Solicite acesso ao administrador Master do sistema.',
      mode: 'none',
      session: null,
      user: null,
      profile: null,
    });
    return authService.getState();
  },

  async signOut(): Promise<void> {
    audit.logout(state.profile);
    sessionStorage.removeItem('erp_demo_session');
    sessionStorage.removeItem('erp_local_session');
    if (isSupabaseConfigured()) {
      const client = getSupabase();
      try {
        await client?.auth.signOut();
      } catch (e) {
        console.warn('[auth] signOut', e);
      }
    }
    resetSupabaseClient();
    setState({
      mode: 'none',
      session: null,
      user: null,
      profile: null,
      loading: false,
      error: null,
    });
  },

  /** Login rápido no PDV por PIN (usuário já listado localmente) */

  /**
   * Login OAuth (Google, GitHub, Azure/Microsoft, Apple, etc.).
   * Requer provedor habilitado no painel Supabase → Authentication → Providers.
   * Redirect volta para a origem atual; detectSessionInUrl já está ativo no client.
   */
  async signInWithOAuth(
    provider: 'google' | 'github' | 'azure' | 'apple' | 'facebook' | 'bitbucket' | 'gitlab'
  ): Promise<{ error: string | null }> {
    if (!isSupabaseConfigured()) {
      return { error: 'Configure o Supabase (URL e anon key) para usar OAuth.' };
    }
    const client = getSupabase();
    if (!client) {
      return { error: 'Cliente Supabase indisponível.' };
    }

    setState({ loading: true, error: null });
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;

    const { data, error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        skipBrowserRedirect: false,
      },
    });

    if (error) {
      audit.loginFailed(`oauth:${provider}`, error.message);
      setState({ loading: false, error: error.message });
      return { error: error.message };
    }

    // O navegador será redirecionado; loading permanece até o retorno
    if (data?.url) {
      // Supabase já inicia o redirect; se não, forçamos
      // (em alguns ambientes o SDK não navega sozinho)
    }
    return { error: null };
  },

  /** Provedores OAuth habilitados via env VITE_OAUTH_PROVIDERS (csv) ou padrão google,github */
  getOAuthProviders(): Array<'google' | 'github' | 'azure' | 'apple'> {
    const raw = (import.meta.env.VITE_OAUTH_PROVIDERS as string | undefined)?.trim();
    const allowed = new Set(['google', 'github', 'azure', 'apple']);
    if (!raw) return ['google', 'github'];
    return raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is 'google' | 'github' | 'azure' | 'apple' => allowed.has(s));
  },

  async changeLocalPassword(userId: string, currentPin: string, newPin: string): Promise<{ ok: boolean; error?: string }> {
    const users = erpStorage.getUsers();
    const u = users.find((x) => x.id === userId);
    if (!u) return { ok: false, error: 'Usuário não encontrado' };
    if (!(await pinMatches(userId, u.pin, currentPin))) {
      return { ok: false, error: 'Senha atual incorreta' };
    }
    if (!newPin || newPin.length < 8) {
      return { ok: false, error: 'Nova senha deve ter no mínimo 8 caracteres' };
    }
    try {
      const hashed = await hashPin(userId, newPin);
      erpStorage.setUserPin(userId, hashed, { alreadyHashed: true });
      const updated = erpStorage.getUsers().find((x) => x.id === userId)!;
      persistLocalSession(updated);
      applyLocalProfile(updated);
      setState({ ...authService.getState(), profile: stripPin(updated) });
      return { ok: true };
    } catch (e: unknown) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },

  async signInWithPin(pin: string): Promise<UserProfile | null> {
    await erpStorage.ready();
    const users = erpStorage.getUsers();
    let match: UserProfile | undefined;
    for (const u of users) {
      if (await pinMatches(u.id, u.pin, pin)) {
        match = u;
        break;
      }
    }
    if (!match) return null;
    applyLocalProfile(match);
    persistLocalSession(match);
    setState({
      mode: state.mode === 'supabase' ? 'supabase' : 'demo',
      profile: stripPin(match),
      loading: false,
      error: null,
    });
    return stripPin(match);
  },
};
