/**
 * Nuvem Fiscal — OAuth 2.0 client_credentials
 * Docs: https://dev.nuvemfiscal.com.br/docs/autenticacao
 *
 * Token URL: https://auth.nuvemfiscal.com.br/oauth/token
 * API prod:  https://api.nuvemfiscal.com.br
 * API sand:  https://api.sandbox.nuvemfiscal.com.br
 *
 * Escopos: nfce nfe empresa (mínimo conforme documento)
 * Em localhost o Vite faz proxy (/api/nuvemfiscal/auth e /api/nuvemfiscal/sandbox|prod).
 */

export type NuvemEnvironment = 'homologacao' | 'producao';

export interface NuvemOAuthCredentials {
  clientId: string;
  clientSecret: string;
  /** Bearer já obtido (opcional — pula OAuth) */
  accessToken?: string;
  environment: NuvemEnvironment;
  /** scopes separados por espaço */
  scope?: string;
}

export interface NuvemTokenResult {
  ok: boolean;
  accessToken?: string;
  tokenType?: string;
  expiresIn?: number;
  expiresAt?: number;
  scope?: string;
  error?: string;
  errorDescription?: string;
  raw?: unknown;
}

const STORAGE_KEY = 'ubj_nuvem_oauth_token';

interface CachedToken {
  accessToken: string;
  expiresAt: number;
  clientId: string;
  environment: NuvemEnvironment;
  scope: string;
}

function authTokenUrl(proxyBase?: string): string {
  if (proxyBase && proxyBase.includes('fiscal-proxy')) {
    return `${proxyBase.replace(/\/$/, '')}/nuvem/auth/oauth/token`;
  }
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return '/api/nuvemfiscal/auth/oauth/token';
  }
  return 'https://auth.nuvemfiscal.com.br/oauth/token';
}

export function nuvemApiBase(environment: NuvemEnvironment, proxyBase?: string): string {
  if (proxyBase) return proxyBase.replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return environment === 'producao' ? '/api/nuvemfiscal/prod' : '/api/nuvemfiscal/sandbox';
  }
  return environment === 'producao'
    ? 'https://api.nuvemfiscal.com.br'
    : 'https://api.sandbox.nuvemfiscal.com.br';
}

function readCache(): CachedToken | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedToken;
  } catch {
    return null;
  }
}

function writeCache(token: CachedToken): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(token));
  } catch {
    /* private mode */
  }
}

export function clearNuvemTokenCache(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Obtém access_token via client_credentials.
 * Reutiliza cache em sessionStorage se ainda válido (> 60s de margem).
 */
export async function fetchNuvemAccessToken(
  creds: NuvemOAuthCredentials,
  forceRefresh = false
): Promise<NuvemTokenResult> {
  const scope = (creds.scope || 'nfce nfe empresa').trim();

  if (creds.accessToken && !creds.clientSecret) {
    return {
      ok: true,
      accessToken: creds.accessToken,
      tokenType: 'Bearer',
      expiresIn: 3600,
      expiresAt: Date.now() + 3600_000,
      scope,
    };
  }

  if (!forceRefresh) {
    const cached = readCache();
    if (
      cached &&
      cached.clientId === creds.clientId &&
      cached.environment === creds.environment &&
      cached.scope === scope &&
      cached.expiresAt > Date.now() + 60_000
    ) {
      return {
        ok: true,
        accessToken: cached.accessToken,
        tokenType: 'Bearer',
        expiresIn: Math.floor((cached.expiresAt - Date.now()) / 1000),
        expiresAt: cached.expiresAt,
        scope: cached.scope,
      };
    }
  }

  const proxyBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_FISCAL_PROXY_URL) ||
    '';
  const serverProxy = Boolean(proxyBase && String(proxyBase).includes('fiscal-proxy'));

  if (!serverProxy && (!creds.clientId?.trim() || !creds.clientSecret?.trim())) {
    return {
      ok: false,
      error: 'invalid_client',
      errorDescription: 'Informe Client ID e Client Secret da Nuvem Fiscal (console → credenciais).',
    };
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: (creds.clientId || 'server').trim(),
    client_secret: (creds.clientSecret || 'server').trim(),
    scope,
  });

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    };
    if (serverProxy) {
      const anon =
        (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
      if (anon) {
        headers.Authorization = `Bearer ${anon}`;
        headers.apikey = anon;
      }
    }
    const res = await fetch(authTokenUrl(String(proxyBase || '')), {
      method: 'POST',
      headers,
      body,
    });

    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      data = { error: 'invalid_response', error_description: text.slice(0, 200) };
    }

    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        error: String(data.error || `http_${res.status}`),
        errorDescription: String(
          data.error_description ||
            data.message ||
            (res.status === 401
              ? 'Client ID/Secret inválidos ou credencial do ambiente errado (sandbox ≠ produção).'
              : `Falha OAuth HTTP ${res.status}`)
        ),
        raw: data,
      };
    }

    const expiresIn = Number(data.expires_in || 3600);
    const expiresAt = Date.now() + expiresIn * 1000;
    const accessToken = String(data.access_token);

    writeCache({
      accessToken,
      expiresAt,
      clientId: creds.clientId.trim(),
      environment: creds.environment,
      scope,
    });

    return {
      ok: true,
      accessToken,
      tokenType: String(data.token_type || 'Bearer'),
      expiresIn,
      expiresAt,
      scope: String(data.scope || scope),
      raw: data,
    };
  } catch (e: unknown) {
    return {
      ok: false,
      error: 'network_error',
      errorDescription:
        e instanceof Error
          ? e.message
          : 'Falha de rede no OAuth. Em produção use proxy (VITE_FISCAL_PROXY_URL) se houver CORS.',
    };
  }
}

/** GET/POST/DELETE autenticado na API Nuvem Fiscal */
export async function nuvemApiRequest(
  creds: NuvemOAuthCredentials,
  method: string,
  path: string,
  body?: unknown,
  proxyBase?: string
): Promise<{ status: number; data: Record<string, unknown> }> {
  const tokenRes = await fetchNuvemAccessToken(creds);
  if (!tokenRes.ok || !tokenRes.accessToken) {
    throw new Error(
      `OAuth Nuvem Fiscal: ${tokenRes.errorDescription || tokenRes.error || 'sem token'}`
    );
  }

  const url = `${nuvemApiBase(creds.environment, proxyBase)}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${tokenRes.accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Token expirado no meio — uma retentativa
  if (res.status === 401) {
    clearNuvemTokenCache();
    const retry = await fetchNuvemAccessToken(creds, true);
    if (!retry.ok || !retry.accessToken) {
      throw new Error(`OAuth Nuvem Fiscal (retry): ${retry.errorDescription || retry.error}`);
    }
    const res2 = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${retry.accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text2 = await res2.text();
    let data2: Record<string, unknown> = {};
    try {
      data2 = text2 ? (JSON.parse(text2) as Record<string, unknown>) : {};
    } catch {
      data2 = { mensagem: text2 };
    }
    return { status: res2.status, data: data2 };
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { mensagem: text || res.statusText };
  }
  return { status: res.status, data };
}

/** Testa OAuth e opcionalmente GET /empresas */
export async function testNuvemOAuth(
  creds: NuvemOAuthCredentials,
  proxyBase?: string
): Promise<{ ok: boolean; message: string; tokenPreview?: string }> {
  const tokenRes = await fetchNuvemAccessToken(creds, true);
  if (!tokenRes.ok || !tokenRes.accessToken) {
    return {
      ok: false,
      message: `OAuth falhou: ${tokenRes.errorDescription || tokenRes.error}`,
    };
  }
  const preview = `${tokenRes.accessToken.slice(0, 12)}…`;
  try {
    const { status, data } = await nuvemApiRequest(creds, 'GET', '/empresas?$top=1', undefined, proxyBase);
    if (status === 401 || status === 403) {
      return {
        ok: false,
        message: `Token obtido, mas API recusou (${status}). Verifique scope "empresa nfce".`,
        tokenPreview: preview,
      };
    }
    return {
      ok: true,
      message: `OAuth OK (${creds.environment}). Token expira em ${tokenRes.expiresIn}s. API empresas HTTP ${status}.`,
      tokenPreview: preview,
    };
  } catch (e: unknown) {
    return {
      ok: true,
      message: `OAuth OK (token válido). Teste de API: ${e instanceof Error ? e.message : String(e)}`,
      tokenPreview: preview,
    };
  }
}
