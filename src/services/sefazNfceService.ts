/**
 * Emissor fiscal real NFC-e (modelo 65) via gateways homologados na SEFAZ.
 *
 * Provedores:
 * - focusnfe: https://doc.focusnfe.com.br (HTTP Basic token)
 * - nuvemfiscal: https://dev.nuvemfiscal.com.br (OAuth2 client_credentials + Bearer)
 * - simulated: local SEM VALOR FISCAL
 *
 * Certificado A1 fica no painel do gateway — nunca no browser.
 */
import type { Branch, Company, Product, Sale, SalePayment } from '../types/erp';
import { erpStorage } from './storage';
import { logAudit } from './auditLogger';
import {
  clearNuvemTokenCache,
  fetchNuvemAccessToken,
  nuvemApiRequest,
  testNuvemOAuth,
  type NuvemOAuthCredentials,
} from './nuvemFiscalOAuth';

export type FiscalProvider = 'focusnfe' | 'nuvemfiscal' | 'simulated';

export interface FiscalGatewayConfig {
  provider: FiscalProvider;
  /** Focus NFe: token do painel. Nuvem Fiscal: access token OU client_secret (com clientId) */
  apiToken: string;
  /** Nuvem Fiscal OAuth client_id */
  clientId?: string;
  /** Nuvem Fiscal OAuth client_secret (se vazio, apiToken é tratado como Bearer pronto) */
  clientSecret?: string;
  environment: 'homologacao' | 'producao';
  autoEmitOnSale: boolean;
  cscId: string;
  cscToken: string;
  series: number;
  nextNumber: number;
  contingencyActive: boolean;
  contingencyJustification: string;
  sefazUf: string;
  municipalityCode: string;
  taxRegime: Company['taxRegime'];
  proxyBaseUrl?: string;
  /** CNPJ da empresa no gateway (Nuvem Fiscal exige empresa cadastrada) */
  emitenteCnpj?: string;
}

export interface NfceEmitResult {
  ok: boolean;
  mode: 'focusnfe' | 'nuvemfiscal' | 'simulated' | 'contingency';
  ref: string;
  status?: string;
  chave?: string;
  numero?: string | number;
  serie?: string | number;
  protocolo?: string;
  qrcodeUrl?: string;
  caminhoXml?: string;
  caminhoDanfe?: string;
  mensagem?: string;
  raw?: unknown;
}

const PAYMENT_MAP: Record<string, string> = {
  dinheiro: '01',
  debito: '04',
  credito: '03',
  pix: '17',
  crediario: '05',
};

const UF_CODE: Record<string, number> = {
  RO: 11, AC: 12, AM: 13, RR: 14, PA: 15, AP: 16, TO: 17,
  MA: 21, PI: 22, CE: 23, RN: 24, PB: 25, PE: 26, AL: 27, SE: 28, BA: 29,
  MG: 31, ES: 32, RJ: 33, SP: 35,
  PR: 41, SC: 42, RS: 43,
  MS: 50, MT: 51, GO: 52, DF: 53,
};

function onlyDigits(s: string): string {
  return (s || '').replace(/\D/g, '');
}

export function getFiscalGatewayConfig(): FiscalGatewayConfig {
  const s = erpStorage.getFiscalConfig() as Partial<FiscalGatewayConfig>;
  const isProd = Boolean(import.meta.env.PROD);
  // Em produção NÃO embutir tokens/secrets via VITE_* (ficam no bundle).
  // Use proxy (VITE_FISCAL_PROXY_URL) ou configure tokens só no painel Fiscal (ainda no device).
  const envToken = isProd
    ? ''
    : (import.meta.env.VITE_FOCUSNFE_TOKEN as string | undefined)?.trim() || '';
  const envNuvem = isProd
    ? ''
    : (import.meta.env.VITE_NUVEMFISCAL_TOKEN as string | undefined)?.trim() || '';
  const envClientId = isProd
    ? ''
    : (import.meta.env.VITE_NUVEMFISCAL_CLIENT_ID as string | undefined)?.trim() || '';
  const envClientSecret = isProd
    ? ''
    : (import.meta.env.VITE_NUVEMFISCAL_CLIENT_SECRET as string | undefined)?.trim() || '';
  const envProvider = (import.meta.env.VITE_FISCAL_PROVIDER as string | undefined)?.trim() as FiscalProvider | undefined;
  const token = String(s.apiToken || envToken || envNuvem || '');
  const provider =
    (s.provider as FiscalProvider) ||
    envProvider ||
    (envNuvem ? 'nuvemfiscal' : envToken ? 'focusnfe' : 'simulated');
  const proxyBaseUrl = String(s.proxyBaseUrl || import.meta.env.VITE_FISCAL_PROXY_URL || '').replace(/\/$/, '');
  const clientSecret = String(s.clientSecret || envClientSecret || '');
  if (isProd && !proxyBaseUrl && (token || clientSecret)) {
    console.warn(
      '[fiscal] Produção sem VITE_FISCAL_PROXY_URL: tokens no navegador são inseguros. Configure um proxy backend.'
    );
  }
  return {
    provider,
    apiToken: token,
    clientId: String(s.clientId || envClientId || ''),
    clientSecret,
    environment: (s.environment as FiscalGatewayConfig['environment']) || 'homologacao',
    autoEmitOnSale: s.autoEmitOnSale !== false,
    cscId: String(s.cscId ?? '1'),
    cscToken: String(s.cscToken ?? ''),
    series: Number(s.series ?? 1),
    nextNumber: Number(s.nextNumber ?? 1),
    contingencyActive: Boolean(s.contingencyActive),
    contingencyJustification: String(s.contingencyJustification ?? ''),
    sefazUf: String(s.sefazUf ?? 'RO'),
    municipalityCode: String(s.municipalityCode ?? '1100205'),
    taxRegime: (s.taxRegime as Company['taxRegime']) || 'simples_nacional',
    proxyBaseUrl,
    emitenteCnpj: String(s.emitenteCnpj || ''),
  };
}

export function saveFiscalGatewayConfig(cfg: Partial<FiscalGatewayConfig>): void {
  const current = getFiscalGatewayConfig();
  erpStorage.saveFiscalConfig({ ...current, ...cfg } as unknown as Record<string, unknown>);
}

export function isRealEmitterConfigured(cfg?: FiscalGatewayConfig): boolean {
  const c = cfg || getFiscalGatewayConfig();
  if (c.provider === 'simulated') return false;
  if (isUbjFiscalProxy(c.proxyBaseUrl)) return true;
  if (c.provider === 'focusnfe') return Boolean(c.apiToken);
  if (c.provider === 'nuvemfiscal') return Boolean(c.apiToken || (c.clientId && c.clientSecret));
  return false;
}

function isUbjFiscalProxy(proxyBaseUrl?: string): boolean {
  return Boolean(proxyBaseUrl && proxyBaseUrl.includes('fiscal-proxy'));
}

function focusBaseUrl(cfg: FiscalGatewayConfig): string {
  if (cfg.proxyBaseUrl) {
    // Edge Function: /functions/v1/fiscal-proxy/focus/{homo|prod}/v2
    if (isUbjFiscalProxy(cfg.proxyBaseUrl)) {
      const env = cfg.environment === 'producao' ? 'prod' : 'homo';
      return `${cfg.proxyBaseUrl.replace(/\/$/, '')}/focus/${env}/v2`;
    }
    return `${cfg.proxyBaseUrl.replace(/\/$/, '')}/v2`;
  }
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return `/api/focusnfe/${cfg.environment === 'producao' ? 'prod' : 'homo'}/v2`;
  }
  return cfg.environment === 'producao'
    ? 'https://api.focusnfe.com.br/v2'
    : 'https://homologacao.focusnfe.com.br/v2';
}

function nuvemBaseUrl(cfg: FiscalGatewayConfig): string {
  if (cfg.proxyBaseUrl) {
    if (isUbjFiscalProxy(cfg.proxyBaseUrl)) {
      const env = cfg.environment === 'producao' ? 'prod' : 'sandbox';
      return `${cfg.proxyBaseUrl.replace(/\/$/, '')}/nuvem/${env}`;
    }
    return cfg.proxyBaseUrl.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return `/api/nuvemfiscal/${cfg.environment === 'producao' ? 'prod' : 'sandbox'}`;
  }
  return cfg.environment === 'producao'
    ? 'https://api.nuvemfiscal.com.br'
    : 'https://api.sandbox.nuvemfiscal.com.br';
}

async function focusRequest(
  cfg: FiscalGatewayConfig,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; data: Record<string, unknown> }> {
  const usingServerProxy = isUbjFiscalProxy(cfg.proxyBaseUrl);
  if (!cfg.apiToken && !usingServerProxy) {
    throw new Error('Token Focus NFe não configurado.');
  }
  const url = `${focusBaseUrl(cfg)}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (usingServerProxy) {
    // Edge Function valida JWT/anon; token Focus fica só no servidor
    const anon =
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
      '';
    headers.Authorization = anon ? `Bearer ${anon}` : `Basic ${btoa(`${cfg.apiToken || ''}:`)}`;
    headers.apikey = anon;
  } else {
    headers.Authorization = `Basic ${btoa(`${cfg.apiToken}:`)}`;
  }
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { mensagem: text || res.statusText };
  }
  return { status: res.status, data };
}


function toNuvemCreds(cfg: FiscalGatewayConfig): NuvemOAuthCredentials {
  return {
    clientId: cfg.clientId || '',
    clientSecret: cfg.clientSecret || '',
    accessToken: cfg.apiToken && !cfg.clientSecret ? cfg.apiToken : undefined,
    environment: cfg.environment,
    scope: 'nfce nfe empresa',
  };
}

async function nuvemRequest(
  cfg: FiscalGatewayConfig,
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; data: Record<string, unknown> }> {
  return nuvemApiRequest(toNuvemCreds(cfg), method, path, body, cfg.proxyBaseUrl);
}

/** Payload Focus NFe (JSON simplificado) */
export function buildFocusPayload(
  sale: Sale,
  company: Company,
  branch: Branch,
  products: Product[],
  cfg: FiscalGatewayConfig
): Record<string, unknown> {
  const cnpj = onlyDigits(cfg.emitenteCnpj || branch.cnpj || company.cnpj);
  const destCpf = onlyDigits(sale.customer?.cpfCnpj || '');

  const items = sale.items.map((item, idx) => {
    const prod = products.find((p) => p.id === item.productId);
    const ncm = onlyDigits(prod?.ncm || '00000000').padStart(8, '0').slice(0, 8);
    const cfop = onlyDigits(prod?.cfop || '5102').slice(0, 4);
    const csosn = String(prod?.csosn || '102');
    const ean = onlyDigits(item.barcode || '') || 'SEM GTIN';
    return {
      numero_item: idx + 1,
      codigo_produto: item.sku || item.productId,
      codigo_barras_comercial: ean,
      descricao: item.name.slice(0, 120),
      codigo_ncm: ncm,
      cfop,
      unidade_comercial: item.unit || 'UN',
      quantidade_comercial: item.quantity,
      valor_unitario_comercial: Number(item.unitPrice.toFixed(4)),
      valor_bruto: Number((item.quantity * item.unitPrice - (item.discount || 0)).toFixed(2)),
      unidade_tributavel: item.unit || 'UN',
      quantidade_tributavel: item.quantity,
      valor_unitario_tributavel: Number(item.unitPrice.toFixed(4)),
      incluir_no_total: '1',
      icms_origem: '0',
      icms_situacao_tributaria: csosn,
      pis_situacao_tributaria: cfg.taxRegime === 'simples_nacional' ? '07' : '01',
      cofins_situacao_tributaria: cfg.taxRegime === 'simples_nacional' ? '07' : '01',
    };
  });

  const formas = (sale.payments || []).map((p: SalePayment) => ({
    forma_pagamento: PAYMENT_MAP[p.method] || '99',
    valor_pagamento: Number(p.amount.toFixed(2)),
  }));

  const payload: Record<string, unknown> = {
    natureza_operacao: 'VENDA DE MERCADORIA',
    data_emissao: new Date().toISOString(),
    tipo_documento: '1',
    finalizacao: '1',
    local_destino: '1',
    presenca_comprador: '1',
    cnpj_emitente: cnpj,
    modalidade_frete: '9',
    items,
    formas_pagamento: formas.length
      ? formas
      : [{ forma_pagamento: '01', valor_pagamento: Number(sale.total.toFixed(2)) }],
    valor_produtos: Number(sale.subtotal.toFixed(2)),
    valor_desconto: Number(sale.discountTotal.toFixed(2)),
    valor_total: Number(sale.total.toFixed(2)),
  };

  if (cfg.series) payload.serie = cfg.series;
  if (cfg.nextNumber) payload.numero = cfg.nextNumber;

  if (destCpf.length === 11) {
    payload.cpf_destinatario = destCpf;
    payload.nome_destinatario = sale.customer?.name || 'CONSUMIDOR FINAL';
  } else if (destCpf.length === 14) {
    payload.cnpj_destinatario = destCpf;
    payload.nome_destinatario = sale.customer?.name || 'CONSUMIDOR FINAL';
  }

  if (cfg.environment === 'homologacao') {
    payload.nome_destinatario = 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL';
  }

  return payload;
}

/** Payload mínimo Nuvem Fiscal (infNFe) */
export function buildNuvemPayload(
  sale: Sale,
  company: Company,
  branch: Branch,
  products: Product[],
  cfg: FiscalGatewayConfig
): Record<string, unknown> {
  const cnpj = onlyDigits(cfg.emitenteCnpj || branch.cnpj || company.cnpj);
  const cUF = UF_CODE[cfg.sefazUf.toUpperCase()] || 11;
  const destCpf = onlyDigits(sale.customer?.cpfCnpj || '');

  const det = sale.items.map((item, idx) => {
    const prod = products.find((p) => p.id === item.productId);
    const ncm = onlyDigits(prod?.ncm || '00000000').padStart(8, '0').slice(0, 8);
    const cfop = Number(onlyDigits(prod?.cfop || '5102').slice(0, 4));
    const csosn = String(prod?.csosn || '102');
    const vProd = Number((item.quantity * item.unitPrice - (item.discount || 0)).toFixed(2));
    return {
      nItem: idx + 1,
      prod: {
        cProd: item.sku || item.productId,
        cEAN: onlyDigits(item.barcode || '') || 'SEM GTIN',
        xProd:
          cfg.environment === 'homologacao' && idx === 0
            ? 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'
            : item.name.slice(0, 120),
        NCM: ncm,
        CFOP: cfop,
        uCom: item.unit || 'UN',
        qCom: item.quantity,
        vUnCom: Number(item.unitPrice.toFixed(4)),
        vProd,
        cEANTrib: onlyDigits(item.barcode || '') || 'SEM GTIN',
        uTrib: item.unit || 'UN',
        qTrib: item.quantity,
        vUnTrib: Number(item.unitPrice.toFixed(4)),
        indTot: 1,
      },
      imposto: {
        ICMS: {
          ICMSSN102: { orig: 0, CSOSN: csosn },
        },
        PIS: { PISOutr: { CST: '49', vBC: 0, pPIS: 0, vPIS: 0 } },
        COFINS: { COFINSOutr: { CST: '49', vBC: 0, pCOFINS: 0, vCOFINS: 0 } },
      },
    };
  });

  const detPag = (sale.payments || []).map((p) => ({
    tPag: PAYMENT_MAP[p.method] || '99',
    vPag: Number(p.amount.toFixed(2)),
  }));

  const ide: Record<string, unknown> = {
    cUF,
    natOp: 'VENDA',
    mod: 65,
    serie: cfg.series,
    nNF: cfg.nextNumber,
    dhEmi: new Date().toISOString(),
    tpNF: 1,
    idDest: 1,
    cMunFG: cfg.municipalityCode,
    tpImp: 4,
    tpEmis: cfg.contingencyActive ? 9 : 1,
    tpAmb: cfg.environment === 'producao' ? 1 : 2,
    finNFe: 1,
    indFinal: 1,
    indPres: 1,
    procEmi: 0,
    verProc: 'UbjCommerce',
  };

  const infNFe: Record<string, unknown> = {
    versao: '4.00',
    ide,
    emit: { CNPJ: cnpj },
    det,
    total: {
      ICMSTot: {
        vBC: 0,
        vICMS: 0,
        vICMSDeson: 0,
        vFCP: 0,
        vBCST: 0,
        vST: 0,
        vFCPST: 0,
        vFCPSTRet: 0,
        vProd: Number(sale.subtotal.toFixed(2)),
        vFrete: 0,
        vSeg: 0,
        vDesc: Number(sale.discountTotal.toFixed(2)),
        vII: 0,
        vIPI: 0,
        vIPIDevol: 0,
        vPIS: 0,
        vCOFINS: 0,
        vOutro: 0,
        vNF: Number(sale.total.toFixed(2)),
      },
    },
    transp: { modFrete: 9 },
    pag: {
      detPag: detPag.length
        ? detPag
        : [{ tPag: '01', vPag: Number(sale.total.toFixed(2)) }],
    },
  };

  if (destCpf.length === 11) {
    infNFe.dest = { CPF: destCpf, xNome: sale.customer?.name || 'CONSUMIDOR FINAL', indIEDest: 9 };
  } else if (destCpf.length === 14) {
    infNFe.dest = { CNPJ: destCpf, xNome: sale.customer?.name || 'CONSUMIDOR FINAL', indIEDest: 9 };
  }

  return {
    ambiente: cfg.environment === 'producao' ? 'producao' : 'homologacao',
    referencia: (sale.idempotencyKey || sale.id).slice(0, 60),
    infNFe,
  };
}

function simulatedEmit(sale: Sale, cfg: FiscalGatewayConfig, reason?: string): NfceEmitResult {
  const ref = (sale.idempotencyKey || sale.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  const chave = Array.from({ length: 44 }, () => Math.floor(Math.random() * 10)).join('');
  const numero = cfg.nextNumber;
  const isContingency = cfg.contingencyActive || Boolean(reason);
  const mode = isContingency ? 'contingency' : 'simulated';
  erpStorage.saveFiscalConfig({
    ...getFiscalGatewayConfig(),
    nextNumber: numero + 1,
  } as unknown as Record<string, unknown>);
  const doc: Record<string, unknown> = {
    id: `nfce_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ref,
    mode,
    status: isContingency ? 'contingencia_offline' : 'simulado_sem_valor_fiscal',
    chave,
    numero,
    serie: cfg.series,
    saleId: sale.id,
    pendingTransmission: isContingency,
    contingencyReason: reason || cfg.contingencyJustification || '',
    createdAt: new Date().toISOString(),
  };
  erpStorage.appendFiscalDoc(doc);
  return {
    ok: true,
    mode,
    ref,
    status: String(doc.status),
    chave,
    numero,
    serie: cfg.series,
    mensagem: isContingency
      ? `Contingência offline (nº ${numero}). Retransmita no Fiscal quando online.`
      : 'SEM VALOR FISCAL — configure Focus NFe ou Nuvem Fiscal para emissão real na SEFAZ.',
  };
}

async function emitViaFocus(
  sale: Sale,
  company: Company,
  branch: Branch,
  cfg: FiscalGatewayConfig
): Promise<NfceEmitResult> {
  const products = erpStorage.getProducts();
  const ref = (sale.idempotencyKey || sale.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  const payload = buildFocusPayload(sale, company, branch, products, cfg);
  const { status, data } = await focusRequest(cfg, 'POST', `/nfce?ref=${encodeURIComponent(ref)}`, payload);
  const st = String(data.status || '');
  const ok = status < 400 && (st === 'autorizado' || st === 'autorizada' || !!data.chave_nfe);
  if (ok) {
    erpStorage.saveFiscalConfig({
      ...cfg,
      nextNumber: Number(data.numero || cfg.nextNumber) + 1,
    } as unknown as Record<string, unknown>);
  }
  const result: NfceEmitResult = {
    ok,
    mode: 'focusnfe',
    ref,
    status: st || (ok ? 'autorizado' : 'erro'),
    chave: data.chave_nfe ? String(data.chave_nfe) : undefined,
    numero: data.numero as string | number | undefined,
    serie: data.serie as string | number | undefined,
    protocolo: data.protocolo ? String(data.protocolo) : undefined,
    qrcodeUrl: data.qrcode_url ? String(data.qrcode_url) : undefined,
    caminhoXml: data.caminho_xml_nota_fiscal ? String(data.caminho_xml_nota_fiscal) : undefined,
    caminhoDanfe: data.caminho_danfe ? String(data.caminho_danfe) : undefined,
    mensagem: String(data.mensagem_sefaz || data.mensagem || (ok ? 'NFC-e autorizada pela SEFAZ (Focus)' : 'Rejeitada')),
    raw: data,
  };
  erpStorage.appendFiscalDoc({
    id: `nfce_${Date.now()}`,
    ref,
    ...result,
    saleId: sale.id,
    pendingTransmission: false,
    createdAt: new Date().toISOString(),
  });
  return result;
}

async function pollNuvemNfce(
  cfg: FiscalGatewayConfig,
  id: string,
  attempts = 8
): Promise<Record<string, unknown>> {
  let last: Record<string, unknown> = {};
  for (let i = 0; i < attempts; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    const { data, status } = await nuvemRequest(cfg, 'GET', `/nfce/${encodeURIComponent(id)}`);
    last = data;
    const st = String(data.status || '').toLowerCase();
    if (status >= 400) break;
    if (
      st.includes('autorizad') ||
      st === 'rejeitado' ||
      st === 'cancelado' ||
      st === 'denegado' ||
      data.chave
    ) {
      break;
    }
  }
  return last;
}

async function emitViaNuvem(
  sale: Sale,
  company: Company,
  branch: Branch,
  cfg: FiscalGatewayConfig
): Promise<NfceEmitResult> {
  const products = erpStorage.getProducts();
  const ref = (sale.idempotencyKey || sale.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  const payload = buildNuvemPayload(sale, company, branch, products, cfg);
  let { status, data } = await nuvemRequest(cfg, 'POST', '/nfce', payload);

  // Processamento assíncrono: consulta até autorizar/rejeitar
  const id = String(data.id || '');
  let st = String(data.status || data.situacao || '').toLowerCase();
  if (id && status < 400 && (st === 'pendente' || st === 'processando' || st === '' || !data.chave)) {
    data = await pollNuvemNfce(cfg, id);
    st = String(data.status || '').toLowerCase();
  }

  const chave =
    data.chave ||
    data.chave_acesso ||
    (data.autorizacao as { chave_acesso?: string } | undefined)?.chave_acesso;
  const ok =
    status < 400 &&
    (st.includes('autorizad') || st === 'concluido' || Boolean(chave && !st.includes('rejeit')));

  if (ok) {
    erpStorage.saveFiscalConfig({
      ...cfg,
      nextNumber: Number(data.numero || cfg.nextNumber) + 1,
    } as unknown as Record<string, unknown>);
  }

  const auth = data.autorizacao as Record<string, unknown> | undefined;
  const result: NfceEmitResult = {
    ok,
    mode: 'nuvemfiscal',
    ref: id || ref,
    status: st || (ok ? 'autorizado' : 'erro'),
    chave: chave ? String(chave) : undefined,
    numero: (data.numero as string | number) || cfg.nextNumber,
    serie: (data.serie as string | number) || cfg.series,
    protocolo: auth?.numero_protocolo
      ? String(auth.numero_protocolo)
      : data.protocolo
        ? String(data.protocolo)
        : undefined,
    qrcodeUrl: data.link_qrcode || data.qrcode ? String(data.link_qrcode || data.qrcode) : undefined,
    caminhoXml: data.link_xml ? String(data.link_xml) : undefined,
    caminhoDanfe: data.link_pdf || data.link_danfe ? String(data.link_pdf || data.link_danfe) : undefined,
    mensagem: String(
      (auth && auth.motivo_status) ||
        data.mensagem ||
        data.message ||
        (ok ? 'NFC-e autorizada pela SEFAZ (Nuvem Fiscal OAuth2)' : JSON.stringify(data).slice(0, 220))
    ),
    raw: data,
  };
  erpStorage.appendFiscalDoc({
    id: `nfce_${Date.now()}`,
    ref: result.ref,
    ...result,
    saleId: sale.id,
    pendingTransmission: false,
    createdAt: new Date().toISOString(),
  });
  return result;
}

export async function emitNfceForSale(
  sale: Sale,
  company: Company,
  branch: Branch
): Promise<NfceEmitResult> {
  const cfg = getFiscalGatewayConfig();
  const ref = (sale.idempotencyKey || sale.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);

  const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const forceContingency =
    cfg.contingencyActive ||
    browserOffline ||
    (typeof erpStorage.getOnlineStatus === 'function' && !erpStorage.getOnlineStatus());

  if (!isRealEmitterConfigured(cfg)) {
    const r = simulatedEmit(sale, cfg, forceContingency ? 'Sem emissor real configurado' : undefined);
    logAudit({
      category: 'sale',
      action: 'fiscal.nfce_simulated',
      summary: `NFC-e SEM VALOR FISCAL ref=${ref}`,
      entityType: 'sale',
      entityId: sale.id,
    });
    return r;
  }

  if (forceContingency) {
    const why = browserOffline
      ? 'Sem conexão de rede'
      : cfg.contingencyActive
        ? cfg.contingencyJustification || 'Contingência ativada'
        : 'Sistema offline';
    if (cfg.contingencyActive && (cfg.contingencyJustification || '').trim().length < 15) {
      return {
        ok: false,
        mode: 'contingency',
        ref,
        status: 'erro',
        mensagem: 'Justificativa de contingência: mínimo 15 caracteres.',
      };
    }
    const r = simulatedEmit(sale, { ...cfg, contingencyActive: true }, why);
    logAudit({
      category: 'sale',
      action: 'fiscal.nfce_contingency',
      summary: `Contingência ref=${ref}: ${why}`,
      entityType: 'sale',
      entityId: sale.id,
    });
    return r;
  }

  try {
    const result =
      cfg.provider === 'nuvemfiscal'
        ? await emitViaNuvem(sale, company, branch, cfg)
        : await emitViaFocus(sale, company, branch, cfg);

    logAudit({
      category: 'sale',
      action: result.ok ? 'fiscal.nfce_authorized' : 'fiscal.nfce_rejected',
      summary: `NFC-e ${result.ok ? 'OK' : 'ERRO'} [${result.mode}] ${result.chave || ref}`,
      severity: result.ok ? 'info' : 'warning',
      entityType: 'sale',
      entityId: sale.id,
      metadata: { provider: result.mode, status: result.status },
    });
    return result;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logAudit({
      category: 'sale',
      action: 'fiscal.nfce_error',
      summary: `Erro NFC-e: ${msg}`,
      severity: 'error',
      entityType: 'sale',
      entityId: sale.id,
    });
    const fallback = simulatedEmit(sale, { ...cfg, contingencyActive: true }, `Falha API: ${msg}`);
    fallback.mensagem = `Falha no emissor (${msg}). Gravado em contingência local.`;
    return fallback;
  }
}

export async function consultNfce(ref: string): Promise<Record<string, unknown>> {
  const cfg = getFiscalGatewayConfig();
  if (cfg.provider === 'nuvemfiscal') {
    const { data } = await nuvemRequest(cfg, 'GET', `/nfce/${encodeURIComponent(ref)}`);
    return data;
  }
  const { data } = await focusRequest(cfg, 'GET', `/nfce/${encodeURIComponent(ref)}?completa=1`);
  return data;
}

export async function cancelNfce(ref: string, justificativa: string): Promise<Record<string, unknown>> {
  const cfg = getFiscalGatewayConfig();
  if (justificativa.trim().length < 15) throw new Error('Justificativa mínima: 15 caracteres.');
  if (cfg.provider === 'nuvemfiscal') {
    const { data, status } = await nuvemRequest(cfg, 'POST', `/nfce/${encodeURIComponent(ref)}/cancelamento`, {
      justificativa: justificativa.trim(),
    });
    if (status >= 400) throw new Error(String(data.mensagem || data.message || 'Falha cancelamento'));
    return data;
  }
  const { data, status } = await focusRequest(cfg, 'DELETE', `/nfce/${encodeURIComponent(ref)}`, {
    justificativa: justificativa.trim(),
  });
  if (status >= 400) throw new Error(String(data.mensagem || data.mensagem_sefaz || 'Falha cancelamento'));
  logAudit({ category: 'sale', action: 'fiscal.nfce_canceled', summary: `Cancelada ref=${ref}`, severity: 'warning' });
  return data;
}

export function listPendingContingency(): Array<Record<string, unknown>> {
  return erpStorage
    .getFiscalDocs()
    .filter((d) => d.pendingTransmission === true || d.status === 'contingencia_offline');
}

export async function retransmitContingencyDoc(doc: Record<string, unknown>): Promise<NfceEmitResult> {
  const cfg = getFiscalGatewayConfig();
  if (!isRealEmitterConfigured(cfg)) {
    return { ok: false, mode: 'contingency', ref: String(doc.ref || ''), mensagem: 'Configure emissor real.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, mode: 'contingency', ref: String(doc.ref || ''), mensagem: 'Ainda offline.' };
  }
  const saleId = String(doc.saleId || '');
  const sale = erpStorage.getSales().find((s) => s.id === saleId);
  if (!sale) {
    return { ok: false, mode: 'contingency', ref: String(doc.ref || ''), mensagem: 'Venda não encontrada.' };
  }
  const companies = erpStorage.getCompanies();
  const company = companies.find((c) => c.id === sale.companyId) || companies[0];
  const branches = erpStorage.getBranches();
  const branch = branches.find((b) => b.id === sale.branchId) || branches[0];
  if (!company || !branch) {
    return { ok: false, mode: 'contingency', ref: String(doc.ref || ''), mensagem: 'Empresa/filial ausente.' };
  }
  const newSale: Sale = {
    ...sale,
    idempotencyKey: `${(sale.idempotencyKey || sale.id).slice(0, 40)}-r${Date.now().toString(36)}`,
  };
  const savedFlag = cfg.contingencyActive;
  saveFiscalGatewayConfig({ contingencyActive: false });
  try {
    const result = await emitNfceForSale(newSale, company, branch);
    if (result.ok && (result.mode === 'focusnfe' || result.mode === 'nuvemfiscal')) {
      const all = erpStorage.getFiscalDocs();
      erpStorage.saveFiscalDocs(
        all.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                pendingTransmission: false,
                status: 'retransmitido',
                transmittedAt: new Date().toISOString(),
                newRef: result.ref,
                newChave: result.chave,
              }
            : d
        )
      );
    }
    return result;
  } finally {
    if (savedFlag) saveFiscalGatewayConfig({ contingencyActive: true });
  }
}

export async function retransmitAllPending(): Promise<{
  total: number;
  ok: number;
  fail: number;
  results: NfceEmitResult[];
}> {
  const pending = listPendingContingency().filter((d) => d.pendingTransmission !== false);
  const results: NfceEmitResult[] = [];
  let ok = 0;
  let fail = 0;
  for (const doc of pending) {
    const r = await retransmitContingencyDoc(doc);
    results.push(r);
    if (r.ok && (r.mode === 'focusnfe' || r.mode === 'nuvemfiscal')) ok += 1;
    else fail += 1;
  }
  return { total: pending.length, ok, fail, results };
}

export async function testFocusConnection(): Promise<{ ok: boolean; message: string }> {
  return testEmitterConnection();
}

export async function testEmitterConnection(): Promise<{ ok: boolean; message: string }> {
  const cfg = getFiscalGatewayConfig();
  if (!isRealEmitterConfigured(cfg)) {
    return { ok: false, message: 'Nenhum emissor real configurado (token/credenciais).' };
  }
  try {
    if (cfg.provider === 'nuvemfiscal') {
      const r = await testNuvemOAuth(toNuvemCreds(cfg), cfg.proxyBaseUrl);
      return { ok: r.ok, message: r.message };
    }
    const { status, data } = await focusRequest(cfg, 'GET', '/nfce/__ubj_ping_test__');
    if (status === 401 || status === 403) {
      return { ok: false, message: 'Token Focus inválido (401/403).' };
    }
    if (status === 404 || status === 200 || status === 422) {
      return { ok: true, message: `Focus NFe OK (${cfg.environment}). HTTP ${status}.` };
    }
    return { ok: status < 500, message: `HTTP ${status}: ${String(data.mensagem || '').slice(0, 120)}` };
  } catch (e: unknown) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

/** Aplica resultado da NFC-e na venda (campos fiscais) */
export function applyNfceToSale(sale: Sale, nfce: NfceEmitResult): Sale {
  return {
    ...sale,
    fiscalKey: nfce.chave,
    fiscalStatus:
      !nfce.ok
        ? 'pendente'
        : nfce.mode === 'focusnfe' || nfce.mode === 'nuvemfiscal'
          ? 'emitida'
          : 'contingencia_offline',
    fiscalProtocol: nfce.protocolo,
    fiscalQrcodeUrl: nfce.qrcodeUrl,
    fiscalDanfeUrl: nfce.caminhoDanfe,
    fiscalProvider: nfce.mode,
    fiscalRef: nfce.ref,
  };
}

export { clearNuvemTokenCache, fetchNuvemAccessToken, testNuvemOAuth } from './nuvemFiscalOAuth';
