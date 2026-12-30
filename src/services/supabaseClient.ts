/**
 * Cliente Supabase centralizado.
 * Prioridade de configuração:
 * 1. Variáveis de ambiente Vite (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
 * 2. Config salva em localStorage via Sync Center / setup
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { erpStorage } from './storage';
import type { SupabaseConfig } from '../types/erp';

let supabaseInstance: SupabaseClient | null = null;
let lastConfigKey = '';

function resolveConfig(): SupabaseConfig {
  const fromEnvUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const fromEnvKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  if (fromEnvUrl && fromEnvKey) {
    return {
      projectUrl: fromEnvUrl,
      publishableKey: fromEnvKey,
      isConnected: true,
      lastTestedAt: new Date().toISOString(),
    };
  }

  return erpStorage.getSupabaseConfig();
}

export function getSupabaseConfigResolved(): SupabaseConfig {
  return resolveConfig();
}

export function isSupabaseConfigured(): boolean {
  const c = resolveConfig();
  return Boolean(c.projectUrl && c.publishableKey && c.projectUrl.startsWith('http'));
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const config = resolveConfig();
  const configKey = `${config.projectUrl}::${config.publishableKey}`;

  if (supabaseInstance && lastConfigKey === configKey) {
    return supabaseInstance;
  }

  try {
    supabaseInstance = createClient(config.projectUrl, config.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      global: {
        headers: {
          'x-client-info': 'ubj-commerce/1.8.1',
        },
      },
    });
    lastConfigKey = configKey;
    return supabaseInstance;
  } catch (e) {
    console.warn('[supabaseClient] Falha ao inicializar:', e);
    supabaseInstance = null;
    lastConfigKey = '';
    return null;
  }
}

export function resetSupabaseClient(): void {
  supabaseInstance = null;
  lastConfigKey = '';
}

/**
 * Testa conectividade básica com o projeto (lista tabelas públicas via REST).
 */
export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  message: string;
  latencyMs?: number;
}> {
  const client = getSupabase();
  if (!client) {
    return {
      ok: false,
      message: 'Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY ou configure no Centro de Sync.',
    };
  }

  const started = performance.now();
  try {
    // Query leve: tenta ler companies com limit 1 (RLS pode retornar vazio, mas 200/OK)
    const { error } = await client.from('companies').select('id').limit(1);
    const latencyMs = Math.round(performance.now() - started);

    if (error) {
      // Código de relação inexistente indica que a migration ainda não rodou
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        return {
          ok: false,
          message: `Conectou ao projeto, mas a migration ainda não foi aplicada (${error.message}). Execute supabase/migrations/20261106000001_initial_schema.sql no SQL Editor.`,
          latencyMs,
        };
      }
      // RLS sem sessão pode negar — ainda assim prova que a API responde
      if (error.code === 'PGRST301' || error.message?.toLowerCase().includes('jwt') || error.code === '42501') {
        return {
          ok: true,
          message: `API respondeu (${latencyMs} ms). Autenticação/RLS ativa — faça login para ler dados.`,
          latencyMs,
        };
      }
      return { ok: false, message: error.message || 'Erro desconhecido', latencyMs };
    }

    return {
      ok: true,
      message: `Conexão OK (${latencyMs} ms)`,
      latencyMs,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Falha de rede: ${msg}` };
  }
}

/**
 * Caminho do arquivo de migration (para documentação / UI).
 */
export const MIGRATION_FILE =
  'supabase/migrations/20261106000001_initial_schema.sql';

export const MIGRATION_FILES = [
  'supabase/migrations/20261106000001_initial_schema.sql',
  'supabase/migrations/20261106000002_rls_hardening.sql',
  'supabase/migrations/20261106000003_user_roles_note.sql',
  'supabase/migrations/20261106000004_audit_logs.sql',
  'supabase/migrations/20261128000005_rls_privilege_hardening.sql',
  'supabase/migrations/20261229000006_licenses.sql',
] as const;
