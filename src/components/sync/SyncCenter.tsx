import { downloadBackupFile, restoreBackupFromFile, backupSummary } from '../../services/backupService';
import React, { useState, useEffect } from 'react';
import { OutboxEvent, SupabaseConfig } from '../../types/erp';
import { erpStorage } from '../../services/storage';
import { syncEngine } from '../../services/syncEngine';
import { getSupabase, testSupabaseConnection, resetSupabaseClient, MIGRATION_FILE, isSupabaseConfigured } from '../../services/supabaseClient';
import { 
  RefreshCw, 
  Database, 
  Wifi, 
  WifiOff, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Code, 
  Copy, 
  Check, 
  Trash2, 
  RotateCcw,
  ShieldCheck,
  Server,
  Github
, Download, Upload, HardDrive} from 'lucide-react';

interface SyncCenterProps {
  isOnline: boolean;
  onToggleOnline: () => void;
}

export const SyncCenter: React.FC<SyncCenterProps> = ({ isOnline, onToggleOnline }) => {
  const [outbox, setOutbox] = useState<OutboxEvent[]>([]);
  const [config, setConfig] = useState<SupabaseConfig>(erpStorage.getSupabaseConfig());
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [copiedSql, setCopiedSql] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [selectedEventPayload, setSelectedEventPayload] = useState<OutboxEvent | null>(null);

  const loadOutbox = () => {
    setOutbox(erpStorage.getOutbox());
    setConfig(erpStorage.getSupabaseConfig());
  };

  useEffect(() => {
    loadOutbox();
    const unsubscribe = syncEngine.subscribe(() => {
      loadOutbox();
    });
    return unsubscribe;
  }, []);

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      const res = await syncEngine.processOutbox();
      if (res.totalProcessed === 0) {
        setSyncFeedback('Fila vazia ou todos os eventos já foram sincronizados com sucesso.');
      } else {
        setSyncFeedback(`Sincronização (${res.mode}): ${res.syncedCount} confirmados (ACK), ${res.failedCount} falhas.`);
      }
    } catch (e: any) {
      setSyncFeedback('Erro ao processar sincronização: ' + e.message);
    } finally {
      setIsSyncing(false);
      loadOutbox();
    }
  };

  const handleTestSupabaseConnection = async () => {
    setTestStatus('testing');
    setSyncFeedback(null);
    resetSupabaseClient();
    erpStorage.saveSupabaseConfig(config);

    try {
      const result = await testSupabaseConnection();
      if (result.ok) {
        setTestStatus('success');
        const updated = { ...config, isConnected: true, lastTestedAt: new Date().toISOString() };
        setConfig(updated);
        erpStorage.saveSupabaseConfig(updated);
        setSyncFeedback(result.message);
      } else {
        setTestStatus('error');
        setSyncFeedback(result.message);
      }
    } catch (e: any) {
      setTestStatus('error');
      setSyncFeedback(e?.message || 'Falha no teste de conexão');
    }
  };

  const handleClearSynced = () => {
    erpStorage.clearSyncedOutbox();
    loadOutbox();
  };

  const handleCopySql = () => {
    const hint = `Abra o arquivo do repositório:\n${MIGRATION_FILE}\n\nCole o conteúdo completo no SQL Editor do painel Supabase e execute.`;
    navigator.clipboard.writeText(hint);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const pendingCount = outbox.filter(e => e.status === 'pending' || e.status === 'failed').length;
  const syncedCount = outbox.filter(e => e.status === 'synced').length;

  return (
    <div data-testid="sync-center" className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Sincronização Offline & Supabase Cloud</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Arquitetura Outbox Pattern: vendas e movimentos operam 100% offline e sincronizam com idempotência.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Online / Offline switch */}
          <button
            onClick={onToggleOnline}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              isOnline
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 animate-pulse'
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-600" />
                <span>Internet Ativa (Nuvem)</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-600" />
                <span>Queda de Conexão (Modo Offline)</span>
              </>
            )}
          </button>

          <button
            data-testid="sync-manual"
            onClick={handleManualSync}
            disabled={isSyncing || !isOnline || pendingCount === 0}
            className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50 transition-colors shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Processar Fila Outbox</span>
          </button>
        </div>
      </div>

      {syncFeedback && (
        <div data-testid="sync-feedback" className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{syncFeedback}</span>
        </div>
      )}

      {/* Grid: Credentials & Status on Left, Outbox Queue on Right */}

      {/* GitHub — código-fonte e versionamento */}
      <div className="mb-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-700 p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <Github className="w-6 h-6 text-white shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-white">Repositório GitHub</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Código-fonte do UbjCommerce. Use Git no terminal da pasta do projeto para
              clonar, puxar e enviar alterações. Não versiona dados do PDV (IndexedDB).
            </p>
            <a
              href="https://github.com/neimargomespvh/comercio.git"
              target="_blank"
              rel="noreferrer"
              className="inline-block mt-2 text-xs font-mono text-orange-400 hover:text-orange-300 break-all"
            >
              https://github.com/neimargomespvh/comercio.git
            </a>
            <pre className="mt-3 text-[11px] bg-black/40 rounded-lg p-3 overflow-x-auto text-emerald-300/90 leading-relaxed">{`# Na pasta do projeto (com Git instalado)
git remote -v
git remote add origin https://github.com/neimargomespvh/comercio.git
git branch -M main
git pull origin main --allow-unrelated-histories
git add .
git commit -m "sync: UbjCommerce local"
git push -u origin main`}</pre>
            <p className="text-[10px] text-slate-500 mt-2">
              Autenticação: use Personal Access Token do GitHub ou <code className="text-slate-400">gh auth login</code>.
              Nunca grave token em scripts versionados.
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 overflow-hidden">
        {/* LEFT COLUMN: Supabase Connection & SQL Migrations */}
        <div className="lg:col-span-1 flex flex-col gap-5 overflow-y-auto pr-1">
          {/* Connection Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-xs text-slate-900">Configuração Supabase</span>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                config.isConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
              }`}>
                {config.isConnected ? 'Conectado' : 'Aguardando Teste'}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Project URL do Supabase *</label>
                <input
                  type="text"
                  value={config.projectUrl}
                  onChange={e => setConfig({ ...config, projectUrl: e.target.value })}
                  placeholder="https://seu-projeto.supabase.co"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Chave Pública (Publishable / Anon Key) *
                </label>
                <input
                  type="text"
                  value={config.publishableKey}
                  onChange={e => setConfig({ ...config, publishableKey: e.target.value })}
                  placeholder="sb_publishable_..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                />
                <p className="text-[10px] text-slate-600 mt-1">
                  Conforme o plano técnico: use apenas a chave pública (sb_publishable_). Chaves secretas nunca devem estar no cliente.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleTestSupabaseConnection}
                  disabled={testStatus === 'testing'}
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-semibold text-xs transition-colors flex items-center gap-1.5"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>{testStatus === 'testing' ? 'Testando...' : 'Testar Conexão'}</span>
                </button>

                {testStatus === 'success' && (
                  <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> OK
                  </span>
                )}
                {testStatus === 'error' && (
                  <span className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Falha URL/Key
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Migration Generator Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code className="w-4 h-4 text-indigo-600" />
                <span className="font-bold text-xs text-slate-900">Script SQL Migration 001</span>
              </div>
              <button
                onClick={handleCopySql}
                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-[11px] font-semibold flex items-center gap-1"
              >
                {copiedSql ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSql ? 'Copiado!' : 'Copiar SQL'}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500">
              Esquema PostgreSQL completo para o Supabase: inclui empresas, filiais, produtos, estoque imutável, vendas, financeiro e políticas RLS de isolamento.
            </p>

            <pre className="p-3 bg-slate-900 text-emerald-400 rounded-lg text-[10px] font-mono h-40 overflow-y-auto leading-relaxed whitespace-pre-wrap">
{`Migrations (nesta ordem):
1) 20261106000001_initial_schema.sql
2) 20261106000002_rls_hardening.sql

1. Abra o painel do Supabase → SQL Editor
2. Cole e execute cada arquivo
3. Volte e clique em "Testar Conexão"

A 001 cria tabelas + RLS base.
A 002 endurece profiles, companies e grants.`}
            </pre>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Outbox Queue & ACK monitor */}
        <div className="lg:col-span-2 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Outbox Header */}
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Fila Local Outbox (Append-Only)
              </span>
              <span className="text-xs text-slate-500">
                Pendentes: <strong data-testid="sync-pending-count" className="text-amber-600 tabular-nums">{pendingCount}</strong> · Sincronizados: <strong className="text-emerald-600 tabular-nums">{syncedCount}</strong>
              </span>
            </div>

            {syncedCount > 0 && (
              <button
                onClick={handleClearSynced}
                className="text-xs text-slate-500 hover:text-rose-600 flex items-center gap-1 transition-colors"
                title="Limpar eventos confirmados com ACK"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpar Sincronizados</span>
              </button>
            )}
          </div>

          {/* Outbox Event List */}
          <div className="flex-1 overflow-y-auto">
            {outbox.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                A fila Outbox está vazia. Novas vendas ou movimentos serão enfileirados aqui para garantia de entrega única.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Horário UTC</th>
                    <th className="py-2.5 px-4">Entidade</th>
                    <th className="py-2.5 px-4">Ação</th>
                    <th className="py-2.5 px-4">Chave de Idempotência</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                    <th className="py-2.5 px-4 text-center">Retentativas</th>
                    <th className="py-2.5 px-4 text-center">Inspecionar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {outbox.map(evt => {
                    const isSynced = evt.status === 'synced';
                    const isPending = evt.status === 'pending';
                    const isFailed = evt.status === 'failed';
                    return (
                      <tr key={evt.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 text-[11px] text-slate-500">
                          {new Date(evt.createdAt).toLocaleTimeString('pt-BR')}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 font-sans uppercase text-[11px]">
                          {evt.entity}
                        </td>
                        <td className="py-3 px-4 font-sans text-slate-600 text-[11px] uppercase">
                          {evt.action}
                        </td>
                        <td className="py-3 px-4 text-slate-700 text-[10px] truncate max-w-xs" title={evt.idempotencyKey}>
                          {evt.idempotencyKey}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {isSynced ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 font-semibold font-sans">
                              <CheckCircle2 className="w-3 h-3" /> Sincronizado
                            </span>
                          ) : isFailed ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-rose-50 text-rose-700 font-semibold font-sans">
                              <AlertCircle className="w-3 h-3" /> Falha Conexão
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-amber-50 text-amber-700 font-semibold font-sans">
                              <Clock className="w-3 h-3 animate-spin" /> Pendente
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center tabular-nums font-bold text-slate-700">
                          {evt.retryCount}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => setSelectedEventPayload(evt)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-sans font-semibold transition-colors"
                          >
                            Ver Payload
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      
      {/* BACKUP / RESTORE */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm mb-4">
        <div className="flex items-center gap-2 mb-2">
          <HardDrive className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-800">Backup local</h3>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Exporta produtos, vendas, outbox, usuários e configurações deste dispositivo (JSON).
          Não substitui backup do Supabase em nuvem.
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            disabled={backupBusy}
            onClick={() => {
              try {
                const data = downloadBackupFile();
                const s = backupSummary(data);
                setBackupMsg(
                  `Backup baixado: ${s.products} produtos, ${s.sales} vendas, ${s.outbox} outbox.`
                );
              } catch (e) {
                setBackupMsg(e instanceof Error ? e.message : String(e));
              }
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500"
          >
            <Download className="w-3.5 h-3.5" /> Exportar JSON
          </button>
          <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Restaurar JSON
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (!confirm('Restaurar backup substitui os dados locais deste navegador. Continuar?')) return;
                setBackupBusy(true);
                setBackupMsg(null);
                try {
                  await restoreBackupFromFile(file);
                  setBackupMsg('Backup restaurado. Recarregue a página se a UI não atualizar.');
                  window.location.reload();
                } catch (err) {
                  setBackupMsg(err instanceof Error ? err.message : String(err));
                } finally {
                  setBackupBusy(false);
                }
              }}
            />
          </label>
        </div>
        {backupMsg && (
          <p className="mt-2 text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded px-2 py-1">
            {backupMsg}
          </p>
        )}
      </div>

{/* PAYLOAD INSPECTOR MODAL */}
      {selectedEventPayload && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-slate-900 text-slate-100 rounded-xl shadow-2xl max-w-xl w-full overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-white">
                  Payload JSON - {selectedEventPayload.entity.toUpperCase()} ({selectedEventPayload.uuid})
                </h3>
                <div className="text-[11px] text-slate-400 font-mono">
                  Idempotency: {selectedEventPayload.idempotencyKey}
                </div>
              </div>
              <button onClick={() => setSelectedEventPayload(null)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 font-mono text-xs">
              <pre className="text-emerald-400 leading-relaxed">
                {JSON.stringify(selectedEventPayload.payload, null, 2)}
              </pre>
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedEventPayload(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
