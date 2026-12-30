import React, { useEffect, useState } from 'react';
import { Company, Branch } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { logAudit } from '../../services/auditLogger';
import { validate, NfeDestRules, FiscalGatewayRules } from '../../utils/validation';
import { applyMask, unmask } from '../../utils/masks';
import {
  getFiscalGatewayConfig,
  saveFiscalGatewayConfig,
  testEmitterConnection,
  isRealEmitterConfigured,
  clearNuvemTokenCache,
  cancelNfce,
  consultNfce,
  listPendingContingency,
  retransmitAllPending,
  retransmitContingencyDoc,
  type FiscalGatewayConfig,
  type FiscalProvider,
} from '../../services/sefazNfceService';
import {
  emitNfe,
  cancelNfe,
  consultNfe,
  type NfeDestinatario,
} from '../../services/nfeNuvemFiscalService';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Key,
  Receipt,
  WifiOff,
  Plug,
  Ban,
  RefreshCw,
} from 'lucide-react';

interface FiscalModuleProps {
  company: Company;
  branch: Branch;
}

export const FiscalModule: React.FC<FiscalModuleProps> = ({ company, branch }) => {
  const [cfg, setCfg] = useState<FiscalGatewayConfig>(() => getFiscalGatewayConfig());
  const [docs, setDocs] = useState(() => erpStorage.getFiscalDocs());
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelRef, setCancelRef] = useState('');
  const [pendingDocs, setPendingDocs] = useState(() => listPendingContingency());
  const [retransmitMsg, setRetransmitMsg] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('Cancelamento solicitado pelo emitente dentro do prazo legal');
  const [nfeMsg, setNfeMsg] = useState<string | null>(null);
  const [nfeSeries, setNfeSeries] = useState(() => Number((getFiscalGatewayConfig() as unknown as { nfeSeries?: number }).nfeSeries || 1));
  const [dest, setDest] = useState<NfeDestinatario>({
    cpfCnpj: '',
    nome: '',
    logradouro: '',
    numero: 'S/N',
    bairro: 'Centro',
    codigoMunicipio: '',
    municipio: '',
    uf: (branch as { state?: string }).state || (company as { state?: string }).state || 'RO',
    cep: '',
  });
  const [nfeSaleId, setNfeSaleId] = useState('');
  const [nfeCancelId, setNfeCancelId] = useState('');


  useEffect(() => {
    setDocs(erpStorage.getFiscalDocs());
    setPendingDocs(listPendingContingency());
  }, []);

  const refreshFiscalLists = () => {
    setDocs(erpStorage.getFiscalDocs());
    setPendingDocs(listPendingContingency());
  };

  const handleRetransmitAll = async () => {
    setBusy(true);
    setRetransmitMsg(null);
    try {
      const r = await retransmitAllPending();
      setRetransmitMsg(
        r.total === 0
          ? 'Nenhuma NFC-e pendente de transmissão.'
          : `Retransmissão: ${r.ok} ok, ${r.fail} falha(s) de ${r.total} pendente(s).`
      );
      refreshFiscalLists();
    } catch (e: unknown) {
      setRetransmitMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const handleRetransmitOne = async (doc: Record<string, unknown>) => {
    setBusy(true);
    try {
      const r = await retransmitContingencyDoc(doc);
      setRetransmitMsg(r.mensagem || (r.ok ? 'Retransmitida' : 'Falha'));
      refreshFiscalLists();
    } catch (e: unknown) {
      setRetransmitMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const patch = (partial: Partial<FiscalGatewayConfig>) => setCfg((c) => ({ ...c, ...partial }));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validate(FiscalGatewayRules, cfg as unknown as Record<string, unknown>);
    if (!check.ok) {
      setTestMsg(check.message || 'Configuração fiscal incompleta.');
      return;
    }
    saveFiscalGatewayConfig(cfg);
    if (cfg.taxRegime !== company.taxRegime) {
      erpStorage.saveCompany({ ...company, taxRegime: cfg.taxRegime });
    }
    logAudit({
      category: 'settings',
      action: 'fiscal.config_saved',
      summary: `Fiscal: provider=${cfg.provider} env=${cfg.environment}`,
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleTest = async () => {
    setBusy(true);
    setTestMsg(null);
    saveFiscalGatewayConfig(cfg);
    const r = await testEmitterConnection();
    setTestMsg(r.message);
    setBusy(false);
  };

  const handleCancel = async () => {
    if (!cancelRef.trim()) return;
    setBusy(true);
    try {
      await cancelNfce(cancelRef.trim(), cancelReason);
      setTestMsg(`Cancelamento enviado para ref ${cancelRef}`);
      setDocs(erpStorage.getFiscalDocs());
    } catch (e: unknown) {
      setTestMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const handleConsult = async () => {
    if (!cancelRef.trim()) return;
    setBusy(true);
    try {
      const data = await consultNfce(cancelRef.trim());
      setTestMsg(`Consulta: status=${String(data.status || '—')} chave=${String(data.chave_nfe || '—')}`);
    } catch (e: unknown) {
      setTestMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const handleEmitNfe = async () => {
    setBusy(true);
    setNfeMsg(null);
    try {
      const destForCheck = {
        ...dest,
        cpfCnpj: unmask('cpfCnpj', dest.cpfCnpj),
        cep: unmask('cep', dest.cep),
        codigoMunicipio: unmask('ibge', dest.codigoMunicipio),
        uf: applyMask('uf', dest.uf),
      };
      const destCheck = validate(NfeDestRules, destForCheck as unknown as Record<string, unknown>);
      if (!destCheck.ok) {
        setNfeMsg(destCheck.message || 'Destinatário incompleto.');
        setBusy(false);
        return;
      }
      const sales = erpStorage.getSales().filter((s) => s.status !== 'canceled');
      const sale = nfeSaleId
        ? sales.find((s) => s.id === nfeSaleId || s.code === nfeSaleId)
        : sales[0];
      if (!sale) {
        setNfeMsg('Informe o código/id de uma venda existente para montar os itens da NF-e.');
        setBusy(false);
        return;
      }
      erpStorage.saveFiscalConfig({
        ...getFiscalGatewayConfig(),
        nfeSeries,
      } as unknown as Record<string, unknown>);
      const r = await emitNfe({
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
        destinatario: destForCheck,
        payments: (sale.payments || []).map((p) => ({ method: p.method, amount: p.amount })),
        additionalInfo: `Pedido/Venda ${sale.code}`,
        indFinal: 0,
      });
      setNfeMsg(r.ok ? `NF-e OK: ${r.chave || r.ref} — ${r.mensagem}` : `Falha: ${r.mensagem}`);
      refreshFiscalLists();
    } catch (e: unknown) {
      setNfeMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const handleCancelNfe = async () => {
    if (!nfeCancelId.trim()) return;
    setBusy(true);
    try {
      await cancelNfe(nfeCancelId.trim(), cancelReason);
      setNfeMsg('Cancelamento NF-e enviado.');
      refreshFiscalLists();
    } catch (e: unknown) {
      setNfeMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  return (

    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Fiscal & NFC-e (SEFAZ)</h1>
        <p className="text-xs mt-1">
          {isRealEmitterConfigured(cfg) ? (
            <span className="text-emerald-700 font-semibold">Emissor real ativo ({cfg.provider})</span>
          ) : (
            <span className="text-amber-700 font-semibold">Modo simulado — documentos SEM VALOR FISCAL</span>
          )}
        </p>
        <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
          Emissão real via <strong>Focus NFe</strong> (gateway homologado na SEFAZ). O certificado digital
          fica no painel Focus — o UbjCommerce envia o JSON da venda e recebe chave/protocolo/QR Code.
        </p>
      </div>

      {saveSuccess && (
        <div className="mb-3 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Configuração salva.
        </div>
      )}
      {testMsg && (
        <div className="mb-3 p-3 bg-sky-50 border border-sky-200 text-sky-900 rounded-lg text-xs whitespace-pre-wrap">
          {testMsg}
        </div>
      )}

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 overflow-y-auto pb-4">
        <form onSubmit={handleSave} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Plug className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-sm text-slate-900">Gateway SEFAZ (Focus NFe)</h3>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Provedor</label>
            <select
              value={cfg.provider}
              onChange={(e) => patch({ provider: e.target.value as FiscalProvider })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            >
              <option value="focusnfe">Focus NFe → SEFAZ</option>
              <option value="nuvemfiscal">Nuvem Fiscal → SEFAZ</option>
              <option value="simulated">Simulação local (SEM VALOR FISCAL)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <Key className="w-3 h-3" /> Token API Focus NFe
            </label>
            <input
              type="password"
              value={cfg.apiToken}
              onChange={(e) => patch({ apiToken: e.target.value })}
              placeholder="Token do painel focusnfe.com.br"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              autoComplete="off"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Focus: token do painel. Nuvem: Bearer ou use Client ID/Secret abaixo.
              Env: VITE_FOCUSNFE_TOKEN / VITE_NUVEMFISCAL_CLIENT_ID
            </p>
          </div>

          {cfg.provider === 'nuvemfiscal' && (
            <div className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
              <p className="text-[11px] font-semibold text-indigo-900">
                OAuth 2.0 client_credentials — Nuvem Fiscal
              </p>
              <p className="text-[10px] text-indigo-800/80 leading-relaxed">
                Console Nuvem Fiscal → Credenciais → crie Client ID/Secret com scopes{' '}
                <code className="bg-white/80 px-1">nfce</code> e{' '}
                <code className="bg-white/80 px-1">empresa</code>. Sandbox e produção usam
                credenciais <strong>diferentes</strong>. Token é obtido em{' '}
                <code className="bg-white/80 px-1">auth.nuvemfiscal.com.br/oauth/token</code> e
                cacheado na sessão do navegador.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client ID *</label>
                  <input
                    value={cfg.clientId || ''}
                    onChange={(e) => {
                      clearNuvemTokenCache();
                      patch({ clientId: e.target.value });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                    placeholder="uuid do client"
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client Secret *</label>
                  <input
                    type="password"
                    value={cfg.clientSecret || ''}
                    onChange={(e) => {
                      clearNuvemTokenCache();
                      patch({ clientSecret: e.target.value });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                    autoComplete="new-password"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bearer opcional (se já tiver access_token)
                </label>
                <input
                  type="password"
                  value={cfg.apiToken || ''}
                  onChange={(e) => patch({ apiToken: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  placeholder="Deixe vazio para obter via OAuth"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ambiente</label>
              <select
                value={cfg.environment}
                onChange={(e) => patch({ environment: e.target.value as 'homologacao' | 'producao' })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="homologacao">Homologação SEFAZ</option>
                <option value="producao">Produção SEFAZ</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Regime (CRT)</label>
              <select
                value={cfg.taxRegime}
                onChange={(e) => patch({ taxRegime: e.target.value as Company['taxRegime'] })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="simples_nacional">Simples Nacional</option>
                <option value="lucro_presumido">Lucro Presumido</option>
                <option value="lucro_real">Lucro Real</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Série NFC-e</label>
              <input
                type="number"
                min={1}
                value={cfg.series}
                onChange={(e) => patch({ series: parseInt(e.target.value, 10) || 1 })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Próximo nº (opcional)</label>
              <input
                type="number"
                min={1}
                value={cfg.nextNumber}
                onChange={(e) => patch({ nextNumber: parseInt(e.target.value, 10) || 1 })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">CSC ID</label>
              <input
                value={cfg.cscId}
                onChange={(e) => patch({ cscId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">CSC Token (SEFAZ UF)</label>
              <input
                type="password"
                value={cfg.cscToken}
                onChange={(e) => patch({ cscToken: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.autoEmitOnSale}
              onChange={(e) => patch({ autoEmitOnSale: e.target.checked })}
            />
            Emitir NFC-e automaticamente ao finalizar venda no PDV
          </label>

          <div
            className={`rounded-lg border p-3 ${
              cfg.contingencyActive ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.contingencyActive}
                onChange={(e) => patch({ contingencyActive: e.target.checked })}
              />
              <WifiOff className="w-4 h-4" /> Contingência offline (não envia à SEFAZ agora)
            </label>
            {cfg.contingencyActive && (
              <textarea
                className="mt-2 w-full rounded-lg border border-amber-200 px-3 py-2 text-xs"
                rows={2}
                placeholder="Justificativa (mín. 15 caracteres)"
                value={cfg.contingencyJustification}
                onChange={(e) => patch({ contingencyJustification: e.target.value })}
              />
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold"
            >
              Salvar
            </button>
            <button
              type="button"
              disabled={busy || !cfg.apiToken}
              onClick={handleTest}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Testar API
            </button>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Pré-requisitos SEFAZ
            </p>
            <ol className="list-decimal ml-4 space-y-0.5">
              <li>Conta Focus NFe + certificado A1 da empresa</li>
              <li>Empresa habilitada para NFC-e (mod. 65) na UF</li>
              <li>CSC de produção gerado no portal da SEFAZ do estado</li>
              <li>Credenciar Focus (ou seu CNPJ) junto à SEFAZ</li>
            </ol>
            <p className="pt-1">
              Emitente: <strong>{company.name}</strong> · CNPJ {branch.cnpj} · {branch.city}/{branch.state}
            </p>
          </div>
        </form>

        <div className="space-y-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3 text-xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Ban className="w-5 h-5 text-rose-500" />
              <h3 className="font-bold text-sm text-slate-900">Consultar / Cancelar NFC-e</h3>
            </div>
            <label className="block">
              <span className="font-semibold text-slate-700">Referência (ref da venda)</span>
              <input
                value={cancelRef}
                onChange={(e) => setCancelRef(e.target.value)}
                placeholder="idempotencyKey da venda"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700">Justificativa cancelamento</span>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={2}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || !cfg.apiToken}
                onClick={handleConsult}
                className="px-3 py-2 rounded-lg border border-slate-300 font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                Consultar SEFAZ
              </button>
              <button
                type="button"
                disabled={busy || !cfg.apiToken}
                onClick={handleCancel}
                className="px-3 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                Cancelar nota
              </button>
            </div>
            <p className="text-[10px] text-slate-500">
              Cancelamento só é aceito pela SEFAZ em geral até 30 minutos após a autorização.
            </p>
          </div>


          
          <div className="bg-white p-5 rounded-xl border border-indigo-200 shadow-sm space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-indigo-100">
              <Receipt className="w-5 h-5 text-indigo-600" />
              <h3 className="font-bold text-sm text-slate-900">NF-e modelo 55 (Nuvem Fiscal)</h3>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Nota Fiscal Eletrônica B2B. Exige destinatário com CPF/CNPJ, endereço e código IBGE do município.
              Provedor deve ser <strong>Nuvem Fiscal</strong> com scope OAuth <code className="bg-slate-100 px-1">nfe</code>.
            </p>
            <div>
              <label className="text-[11px] font-semibold text-slate-700">Código da venda (itens)</label>
              <input
                value={nfeSaleId}
                onChange={(e) => setNfeSaleId(e.target.value)}
                placeholder="VDN-… ou id (vazio = última venda)"
                className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold">CPF/CNPJ dest. *</label>
                <input value={dest.cpfCnpj} onChange={(e) => setDest({ ...dest, cpfCnpj: applyMask('cpfCnpj', e.target.value) })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Nome *</label>
                <input value={dest.nome} onChange={(e) => setDest({ ...dest, nome: e.target.value })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div className="col-span-2">
                <label className="text-[11px] font-semibold">Logradouro *</label>
                <input value={dest.logradouro} onChange={(e) => setDest({ ...dest, logradouro: e.target.value })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Nº</label>
                <input value={dest.numero} onChange={(e) => setDest({ ...dest, numero: e.target.value })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Bairro *</label>
                <input value={dest.bairro} onChange={(e) => setDest({ ...dest, bairro: e.target.value })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">CEP *</label>
                <input value={dest.cep} onChange={(e) => setDest({ ...dest, cep: applyMask('cep', e.target.value) })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">UF *</label>
                <input value={dest.uf} onChange={(e) => setDest({ ...dest, uf: applyMask('uf', e.target.value) })} maxLength={2} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Município *</label>
                <input value={dest.municipio} onChange={(e) => setDest({ ...dest, municipio: e.target.value })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Cód. IBGE município *</label>
                <input value={dest.codigoMunicipio} onChange={(e) => setDest({ ...dest, codigoMunicipio: applyMask('ibge', e.target.value) })} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" placeholder="7 dígitos" />
              </div>
              <div>
                <label className="text-[11px] font-semibold">Série NF-e</label>
                <input type="number" value={nfeSeries} onChange={(e) => setNfeSeries(Number(e.target.value) || 1)} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
            </div>
            {nfeMsg && (
              <div className="text-[11px] rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700 break-all">
                {nfeMsg}
              </div>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleEmitNfe}
              className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
            >
              Emitir NF-e (modelo 55)
            </button>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="text-[11px] font-semibold">Id/ref para cancelar NF-e</label>
                <input value={nfeCancelId} onChange={(e) => setNfeCancelId(e.target.value)} className="w-full mt-1 px-2 py-1.5 border rounded text-xs" />
              </div>
              <button type="button" disabled={busy} onClick={handleCancelNfe} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold">
                Cancelar NF-e
              </button>
            </div>
          </div>

<div className="bg-white p-5 rounded-xl border border-amber-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-amber-100">
              <div className="flex items-center gap-2">
                <WifiOff className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  Fila de contingência offline
                </h3>
              </div>
              <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                {pendingDocs.length} pendente(s)
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Notas emitidas sem SEFAZ (rede fora, contingência manual ou falha da API) ficam aqui.
              Com token Focus e internet, use <strong>Retransmitir todas</strong> para enviar à SEFAZ.
              A legislação exige justificativa e posterior transmissão (prazo conforme UF).
            </p>
            {retransmitMsg && (
              <div className="text-[11px] rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700">
                {retransmitMsg}
              </div>
            )}
            <button
              type="button"
              disabled={busy || pendingDocs.length === 0}
              onClick={handleRetransmitAll}
              className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-50"
            >
              Retransmitir todas à SEFAZ
            </button>
            <div className="max-h-40 overflow-y-auto space-y-1.5">
              {pendingDocs.length === 0 && (
                <p className="text-xs text-slate-400">Nenhuma nota em contingência.</p>
              )}
              {pendingDocs.slice(0, 20).map((d) => (
                <div
                  key={String(d.id)}
                  className="flex items-center justify-between gap-2 text-[11px] border border-amber-100 rounded-lg px-2.5 py-1.5 bg-amber-50/50"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 truncate">
                      nº {String(d.numero || '—')} · ref {String(d.ref || '').slice(0, 16)}
                    </div>
                    <div className="text-slate-500 truncate">{String(d.contingencyReason || '')}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRetransmitOne(d)}
                    className="shrink-0 text-[10px] font-bold px-2 py-1 rounded bg-white border border-amber-300 text-amber-900 hover:bg-amber-100"
                  >
                    Enviar
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-3">
              <Receipt className="w-5 h-5 text-orange-500" />
              <h3 className="font-bold text-sm text-slate-900">Histórico local de NFC-e</h3>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {docs.length === 0 && <p className="text-xs text-slate-400">Nenhuma emissão ainda.</p>}
              {docs.slice(0, 40).map((d) => (
                <div
                  key={String(d.id || d.ref)}
                  className="text-[11px] border border-slate-100 rounded-lg px-3 py-2"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {String(d.mode || 'nfce')} · {String(d.status || '—')}
                    </span>
                    <span className="text-slate-500">
                      {d.createdAt ? new Date(String(d.createdAt)).toLocaleString('pt-BR') : ''}
                    </span>
                  </div>
                  <div className="font-mono text-slate-600 truncate">
                    ref={String(d.ref || '—')} · chave={String(d.chave || d.accessKey || '—')}
                  </div>
                  {d.mensagem ? (
                    <div className="text-slate-500 mt-0.5">{String(d.mensagem).slice(0, 160)}</div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] text-amber-950 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Importante:</strong> o browser não assina XML com certificado. A Focus NFe (ou outro
              gateway) assina e transmite aos webservices da SEFAZ da sua UF. Em produção, use proxy HTTPS
              (<code className="bg-amber-100 px-1">VITE_FISCAL_PROXY_URL</code>) se o host bloquear CORS.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
