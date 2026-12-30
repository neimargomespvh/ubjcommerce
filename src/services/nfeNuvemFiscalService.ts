/**
 * NF-e modelo 55 via Nuvem Fiscal (OAuth2).
 * Docs: https://dev.nuvemfiscal.com.br/docs/nfe/
 * Endpoint: POST /nfe  |  GET /nfe/{id}  |  POST /nfe/{id}/cancelamento
 */
import type { Branch, Company, Customer, Product, Sale } from '../types/erp';
import { erpStorage } from './storage';
import { logAudit } from './auditLogger';
import { getFiscalGatewayConfig, type FiscalGatewayConfig } from './sefazNfceService';
import {
  nuvemApiRequest,
  type NuvemOAuthCredentials,
} from './nuvemFiscalOAuth';
import { validate, NfeDestRules, isValidCpfCnpj } from '../utils/validation';

export interface NfeDestinatario {
  cpfCnpj: string;
  nome: string;
  email?: string;
  inscricaoEstadual?: string;
  /** 1=Contribuinte ICMS, 2=Isento, 9=Não contribuinte */
  indIEDest?: 1 | 2 | 9;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  codigoMunicipio: string;
  municipio: string;
  uf: string;
  cep: string;
  fone?: string;
}

export interface NfeEmitInput {
  company: Company;
  branch: Branch;
  /** Itens (venda existente ou montagem manual) */
  items: Array<{
    productId?: string;
    sku?: string;
    barcode?: string;
    name: string;
    ncm?: string;
    cfop?: string;
    csosn?: string;
    unit?: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
  }>;
  destinatario: NfeDestinatario;
  natureOperation?: string;
  /** 1=saída, 0=entrada */
  tipoOperacao?: 0 | 1;
  /** 1=interna, 2=interestadual, 3=exterior */
  idDest?: 1 | 2 | 3;
  /** 1=normal, 2=complementar, 3=ajuste, 4=devolução */
  finNFe?: 1 | 2 | 3 | 4;
  /** 0=não, 1=consumidor final */
  indFinal?: 0 | 1;
  /** 0=não se aplica, 1=presencial, 2=internet, 9=outros */
  indPres?: number;
  payments?: Array<{ method: string; amount: number }>;
  additionalInfo?: string;
  saleId?: string;
  reference?: string;
}

export interface NfeEmitResult {
  ok: boolean;
  ref: string;
  id?: string;
  status?: string;
  chave?: string;
  numero?: number | string;
  serie?: number | string;
  protocolo?: string;
  linkXml?: string;
  linkPdf?: string;
  mensagem?: string;
  raw?: unknown;
}

const UF_CODE: Record<string, number> = {
  RO: 11, AC: 12, AM: 13, RR: 14, PA: 15, AP: 16, TO: 17,
  MA: 21, PI: 22, CE: 23, RN: 24, PB: 25, PE: 26, AL: 27, SE: 28, BA: 29,
  MG: 31, ES: 32, RJ: 33, SP: 35,
  PR: 41, SC: 42, RS: 43,
  MS: 50, MT: 51, GO: 52, DF: 53,
};

const PAYMENT_MAP: Record<string, string> = {
  dinheiro: '01',
  debito: '04',
  credito: '03',
  pix: '17',
  crediario: '05',
  boleto: '15',
};

function onlyDigits(s: string): string {
  return (s || '').replace(/\D/g, '');
}

function toCreds(cfg: FiscalGatewayConfig): NuvemOAuthCredentials {
  return {
    clientId: cfg.clientId || '',
    clientSecret: cfg.clientSecret || '',
    accessToken: cfg.apiToken && !cfg.clientSecret ? cfg.apiToken : undefined,
    environment: cfg.environment,
    scope: 'nfe nfce empresa',
  };
}

function nextNfeNumber(cfg: FiscalGatewayConfig): number {
  const key = 'erp_nfe_next_number';
  const stored = Number((erpStorage.getFiscalConfig() as { nfeNextNumber?: number }).nfeNextNumber || 0);
  const n = stored > 0 ? stored : Number(cfg.nextNumber || 1);
  return n;
}

function bumpNfeNumber(cfg: FiscalGatewayConfig, used: number): void {
  erpStorage.saveFiscalConfig({
    ...cfg,
    nfeNextNumber: used + 1,
  } as unknown as Record<string, unknown>);
}

export function buildNfePayload(input: NfeEmitInput, cfg: FiscalGatewayConfig): Record<string, unknown> {
  const cnpj = onlyDigits(cfg.emitenteCnpj || input.branch.cnpj || input.company.cnpj);
  const ufEmit = (cfg.sefazUf || input.branch.state || 'RO').toUpperCase();
  const cUF = UF_CODE[ufEmit] || 11;
  const destDoc = onlyDigits(input.destinatario.cpfCnpj);
  const isCpf = destDoc.length === 11;
  const products = erpStorage.getProducts();

  const det = input.items.map((item, idx) => {
    const prod = item.productId ? products.find((p) => p.id === item.productId) : undefined;
    const ncm = onlyDigits(item.ncm || prod?.ncm || '00000000').padStart(8, '0').slice(0, 8);
    const cfop = Number(onlyDigits(item.cfop || prod?.cfop || (input.idDest === 2 ? '6102' : '5102')).slice(0, 4));
    const csosn = String(item.csosn || prod?.csosn || '102');
    const vProd = Number((item.quantity * item.unitPrice - (item.discount || 0)).toFixed(2));
    const ean = onlyDigits(item.barcode || prod?.barcode || '') || 'SEM GTIN';
    return {
      nItem: idx + 1,
      prod: {
        cProd: item.sku || prod?.sku || item.productId || `ITEM${idx + 1}`,
        cEAN: ean,
        xProd:
          cfg.environment === 'homologacao' && idx === 0
            ? 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'
            : (item.name || prod?.name || 'PRODUTO').slice(0, 120),
        NCM: ncm,
        CFOP: cfop,
        uCom: item.unit || prod?.unit || 'UN',
        qCom: item.quantity,
        vUnCom: Number(item.unitPrice.toFixed(4)),
        vProd,
        cEANTrib: ean,
        uTrib: item.unit || prod?.unit || 'UN',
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

  const vProdSum = det.reduce((s, d) => s + Number(d.prod.vProd), 0);
  const vDesc = input.items.reduce((s, i) => s + (i.discount || 0), 0);
  const vNF = Number((vProdSum).toFixed(2));

  const detPag = (input.payments || []).map((p) => ({
    tPag: PAYMENT_MAP[p.method] || '99',
    vPag: Number(p.amount.toFixed(2)),
  }));
  if (!detPag.length) {
    detPag.push({ tPag: '99', vPag: vNF });
  }

  const nNF = nextNfeNumber(cfg);
  const serie = Number((erpStorage.getFiscalConfig() as { nfeSeries?: number }).nfeSeries || cfg.series || 1);

  const dest: Record<string, unknown> = {
    xNome:
      cfg.environment === 'homologacao'
        ? 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'
        : input.destinatario.nome.slice(0, 60),
    indIEDest: input.destinatario.indIEDest ?? 9,
    enderDest: {
      xLgr: input.destinatario.logradouro.slice(0, 60),
      nro: input.destinatario.numero || 'S/N',
      xCpl: input.destinatario.complemento || undefined,
      xBairro: input.destinatario.bairro.slice(0, 60),
      cMun: onlyDigits(input.destinatario.codigoMunicipio),
      xMun: input.destinatario.municipio.slice(0, 60),
      UF: input.destinatario.uf.toUpperCase().slice(0, 2),
      CEP: onlyDigits(input.destinatario.cep).padStart(8, '0').slice(0, 8),
      cPais: '1058',
      xPais: 'Brasil',
      fone: onlyDigits(input.destinatario.fone || '') || undefined,
    },
  };
  if (isCpf) dest.CPF = destDoc;
  else dest.CNPJ = destDoc;
  if (input.destinatario.email) dest.email = input.destinatario.email;
  if (input.destinatario.inscricaoEstadual && (input.destinatario.indIEDest ?? 9) === 1) {
    dest.IE = onlyDigits(input.destinatario.inscricaoEstadual);
  }

  const ide: Record<string, unknown> = {
    cUF,
    natOp: (input.natureOperation || 'VENDA DE MERCADORIA').slice(0, 60),
    mod: 55,
    serie,
    nNF,
    dhEmi: new Date().toISOString(),
    tpNF: input.tipoOperacao ?? 1,
    idDest: input.idDest ?? 1,
    cMunFG: cfg.municipalityCode || onlyDigits(input.destinatario.codigoMunicipio),
    tpImp: 1,
    tpEmis: 1,
    tpAmb: cfg.environment === 'producao' ? 1 : 2,
    finNFe: input.finNFe ?? 1,
    indFinal: input.indFinal ?? 1,
    indPres: input.indPres ?? 1,
    procEmi: 0,
    verProc: 'UbjCommerce',
  };

  const infNFe: Record<string, unknown> = {
    versao: '4.00',
    ide,
    emit: { CNPJ: cnpj },
    dest,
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
        vProd: Number(vProdSum.toFixed(2)),
        vFrete: 0,
        vSeg: 0,
        vDesc: Number(vDesc.toFixed(2)),
        vII: 0,
        vIPI: 0,
        vIPIDevol: 0,
        vPIS: 0,
        vCOFINS: 0,
        vOutro: 0,
        vNF,
      },
    },
    transp: { modFrete: 9 },
    pag: { detPag },
  };

  if (input.additionalInfo) {
    infNFe.infAdic = { infCpl: input.additionalInfo.slice(0, 5000) };
  }

  return {
    ambiente: cfg.environment === 'producao' ? 'producao' : 'homologacao',
    referencia: (input.reference || input.saleId || `nfe_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60),
    infNFe,
  };
}

async function pollNfe(
  cfg: FiscalGatewayConfig,
  id: string,
  attempts = 10
): Promise<Record<string, unknown>> {
  let last: Record<string, unknown> = {};
  for (let i = 0; i < attempts; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const { data, status } = await nuvemApiRequest(
      toCreds(cfg),
      'GET',
      `/nfe/${encodeURIComponent(id)}`,
      undefined,
      cfg.proxyBaseUrl
    );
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

export async function emitNfe(input: NfeEmitInput): Promise<NfeEmitResult> {
  const cfg = getFiscalGatewayConfig();
  if (cfg.provider !== 'nuvemfiscal') {
    return {
      ok: false,
      ref: '',
      mensagem: 'NF-e modelo 55 via Nuvem Fiscal: selecione o provedor Nuvem Fiscal no Fiscal.',
    };
  }
  if (!cfg.clientId && !cfg.apiToken) {
    return { ok: false, ref: '', mensagem: 'Configure OAuth2 (Client ID/Secret) da Nuvem Fiscal.' };
  }
  const destCheck = validate(NfeDestRules, input.destinatario as unknown as Record<string, unknown>);
  if (!destCheck.ok) {
    return { ok: false, ref: '', mensagem: destCheck.message || 'Destinatário inválido.' };
  }
  if (!input.items?.length) {
    return { ok: false, ref: '', mensagem: 'Informe ao menos um item.' };
  }
  for (const it of input.items) {
    if (!it.name?.trim() || !(it.quantity > 0) || !(it.unitPrice >= 0)) {
      return { ok: false, ref: '', mensagem: 'Cada item precisa de nome, quantidade > 0 e preço ≥ 0.' };
    }
  }

  const payload = buildNfePayload(input, cfg);
  const ref = String(payload.referencia || '');

  try {
    let { status, data } = await nuvemApiRequest(
      toCreds(cfg),
      'POST',
      '/nfe',
      payload,
      cfg.proxyBaseUrl
    );

    const id = String(data.id || '');
    let st = String(data.status || '').toLowerCase();
    if (id && status < 400 && (st === 'pendente' || st === 'processando' || st === '' || !data.chave)) {
      data = await pollNfe(cfg, id);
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
      bumpNfeNumber(cfg, Number(data.numero || nextNfeNumber(cfg)));
    }

    const auth = data.autorizacao as Record<string, unknown> | undefined;
    const result: NfeEmitResult = {
      ok,
      ref: id || ref,
      id: id || undefined,
      status: st || (ok ? 'autorizado' : 'erro'),
      chave: chave ? String(chave) : undefined,
      numero: data.numero as number | string | undefined,
      serie: data.serie as number | string | undefined,
      protocolo: auth?.numero_protocolo
        ? String(auth.numero_protocolo)
        : data.protocolo
          ? String(data.protocolo)
          : undefined,
      linkXml: data.link_xml ? String(data.link_xml) : undefined,
      linkPdf: data.link_pdf || data.link_danfe ? String(data.link_pdf || data.link_danfe) : undefined,
      mensagem: String(
        (auth && auth.motivo_status) ||
          data.mensagem ||
          data.message ||
          (ok ? 'NF-e autorizada pela SEFAZ (Nuvem Fiscal)' : JSON.stringify(data).slice(0, 240))
      ),
      raw: data,
    };

    erpStorage.appendFiscalDoc({
      id: `nfe_${Date.now()}`,
      model: 55,
      type: 'nfe',
      ref: result.ref,
      ...result,
      saleId: input.saleId,
      createdAt: new Date().toISOString(),
    });

    logAudit({
      category: 'sale',
      action: result.ok ? 'fiscal.nfe_authorized' : 'fiscal.nfe_rejected',
      summary: `NF-e ${result.ok ? 'OK' : 'ERRO'} ${result.chave || result.ref}`,
      severity: result.ok ? 'info' : 'warning',
      entityType: 'sale',
      entityId: input.saleId,
      metadata: { status: result.status, chave: result.chave },
    });

    return result;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    logAudit({
      category: 'sale',
      action: 'fiscal.nfe_error',
      summary: `Erro NF-e: ${msg}`,
      severity: 'error',
      entityType: 'sale',
      entityId: input.saleId,
    });
    return { ok: false, ref, mensagem: msg };
  }
}

/** Emite NF-e a partir de uma venda + dados de destinatário (B2B) */
export async function emitNfeFromSale(
  sale: Sale,
  company: Company,
  branch: Branch,
  destinatario: NfeDestinatario,
  opts?: { natureOperation?: string; additionalInfo?: string }
): Promise<NfeEmitResult> {
  return emitNfe({
    company,
    branch,
    saleId: sale.id,
    reference: sale.idempotencyKey || sale.id,
    items: sale.items.map((i) => ({
      productId: i.productId,
      sku: i.sku,
      barcode: i.barcode,
      name: i.name,
      unit: i.unit,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      discount: i.discount,
    })),
    destinatario,
    payments: (sale.payments || []).map((p) => ({ method: p.method, amount: p.amount })),
    natureOperation: opts?.natureOperation,
    additionalInfo: opts?.additionalInfo || `Venda ${sale.code}`,
    indFinal: 0,
    indPres: 1,
  });
}

export async function consultNfe(idOrRef: string): Promise<Record<string, unknown>> {
  const cfg = getFiscalGatewayConfig();
  const { data } = await nuvemApiRequest(
    toCreds(cfg),
    'GET',
    `/nfe/${encodeURIComponent(idOrRef)}`,
    undefined,
    cfg.proxyBaseUrl
  );
  return data;
}

export async function cancelNfe(idOrRef: string, justificativa: string): Promise<Record<string, unknown>> {
  if (justificativa.trim().length < 15) {
    throw new Error('Justificativa mínima: 15 caracteres.');
  }
  const cfg = getFiscalGatewayConfig();
  const { data, status } = await nuvemApiRequest(
    toCreds(cfg),
    'POST',
    `/nfe/${encodeURIComponent(idOrRef)}/cancelamento`,
    { justificativa: justificativa.trim() },
    cfg.proxyBaseUrl
  );
  if (status >= 400) {
    throw new Error(String(data.mensagem || data.message || 'Falha ao cancelar NF-e'));
  }
  logAudit({
    category: 'sale',
    action: 'fiscal.nfe_canceled',
    summary: `NF-e cancelada ${idOrRef}`,
    severity: 'warning',
  });
  return data;
}

/** Destinatário a partir do cliente — endereço livre exige complemento manual na UI */
export function customerToNfeDest(
  c: Customer,
  extra?: Partial<NfeDestinatario>
): NfeDestinatario | null {
  if (!c.cpfCnpj) return null;
  const base: NfeDestinatario = {
    cpfCnpj: c.cpfCnpj,
    nome: c.name,
    email: c.email,
    indIEDest: 9,
    logradouro: extra?.logradouro || String(c.address || 'NAO INFORMADO').slice(0, 60),
    numero: extra?.numero || 'S/N',
    complemento: extra?.complemento,
    bairro: extra?.bairro || 'Centro',
    codigoMunicipio: extra?.codigoMunicipio || '',
    municipio: extra?.municipio || c.city || '',
    uf: extra?.uf || c.state || '',
    cep: extra?.cep || c.zipCode || '',
    fone: c.phone,
  };
  if (!base.codigoMunicipio || !base.uf || !base.cep) {
    // incompleto — UI deve completar
    return { ...base, ...extra };
  }
  return { ...base, ...extra };
}
