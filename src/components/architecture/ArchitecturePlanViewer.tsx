import React, { useState } from 'react';
import { 
  Layers, 
  Terminal, 
  GitBranch, 
  FolderTree, 
  CheckCircle2, 
  Download, 
  ExternalLink,
  Laptop,
  Database,
  RefreshCw,
  FileCode,
  ShieldAlert
} from 'lucide-react';

export const ArchitecturePlanViewer: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'overview' | 'monorepo' | 'desktop' | 'phases' | 'script'>('script');
  const [copiedOneLiner, setCopiedOneLiner] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const handleDownloadBlob = async (url: string, filename: string, mime: string) => {
    try {
      setDownloadStatus(`Preparando download de ${filename}...`);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arrayBuffer = await res.arrayBuffer();
      const blob = new Blob([arrayBuffer], { type: mime });
      const objectUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      // Wait before revoking object URL to avoid truncating download in Chrome/Firefox
      setTimeout(() => {
        window.URL.revokeObjectURL(objectUrl);
      }, 30000);
      setTimeout(() => {
        if (document.body.contains(a)) {
          document.body.removeChild(a);
        }
      }, 1000);
      setDownloadStatus(`Download concluído com sucesso: ${filename} (${(blob.size / 1024).toFixed(0)} KB)!`);
      setTimeout(() => setDownloadStatus(null), 5000);
    } catch (err: any) {
      setDownloadStatus(`Erro: ${err.message}`);
      setTimeout(() => setDownloadStatus(null), 5000);
    }
  };

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Arquitetura & Especificação do Plano Técnico
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Documento-base versão 1.0 (06/11/2026) · Repositório: <code className="font-mono text-slate-700">github.com/neimargomespvh/comercio</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleDownloadBlob('/comercio.zip', 'comercio.zip', 'application/zip')}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar Projeto (.zip)</span>
          </button>
          <button
            onClick={() => handleDownloadBlob('/setup_comercio.sh', 'setup_comercio.sh', 'text/x-shellscript')}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar Script Ubuntu (.sh)</span>
          </button>
          <a
            href="/assets/aistudio/Plano_Completo_ERP_Supabase_GitHub_Linux_df9c8150.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar PDF Original</span>
          </a>
        </div>
      </div>

      {downloadStatus && (
        <div className="mb-4 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2 animate-fade-in font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{downloadStatus}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-lg self-start mb-4 overflow-x-auto">
        <button
          onClick={() => setActiveSection('script')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
            activeSection === 'script' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Script Ubuntu & GitHub</span>
        </button>
        <button
          onClick={() => setActiveSection('overview')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeSection === 'overview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Visão Geral & Camadas
        </button>
        <button
          onClick={() => setActiveSection('monorepo')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeSection === 'monorepo' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Estrutura Monorepo & Git
        </button>
        <button
          onClick={() => setActiveSection('desktop')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeSection === 'desktop' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Tauri 2 (Windows & Linux)
        </button>
        <button
          onClick={() => setActiveSection('phases')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeSection === 'phases' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Cronograma em 12 Fases
        </button>
      </div>

      {/* TAB 0: SCRIPT UBUNTU & GITHUB */}
      {activeSection === 'script' && (
        <div className="flex-1 overflow-y-auto space-y-6">
          {/* Hero Callout */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white p-6 rounded-xl border border-slate-700 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs tracking-wider uppercase">
                <Terminal className="w-4 h-4" />
                <span>Script Inteligente de Instalação no Linux Ubuntu</span>
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                Ambiente Virtual, Supabase DB & Sincronização GitHub
              </h2>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Este script interativo configura a pasta <code className="bg-slate-800 px-1.5 py-0.5 rounded text-emerald-300 font-mono">~/comercio</code> no seu Ubuntu, instala todas as dependências do sistema e do Node.js 20, configura o banco no Supabase com todas as tabelas e políticas RLS, e atualiza o repositório oficial no GitHub.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0">
              <button
                onClick={() => handleDownloadBlob('/instalar.py', 'instalar.py', 'text/x-python')}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Baixar instalar.py (Python)</span>
              </button>
              <button
                onClick={() => handleDownloadBlob('/comercio.zip', 'comercio.zip', 'application/zip')}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar comercio.zip (100% OK)</span>
              </button>
            </div>
          </div>

          {/* Quick Terminal Command Box for Python venv */}
          <div className="bg-slate-900 text-slate-100 p-5 rounded-xl border border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-emerald-400 font-semibold flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                Executar dentro do seu ambiente virtual (venv) no Ubuntu:
              </span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`python3 instalar.py`);
                  setCopiedOneLiner(true);
                  setTimeout(() => setCopiedOneLiner(false), 2500);
                }}
                className="text-xs text-slate-400 hover:text-white transition-colors"
              >
                {copiedOneLiner ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
            <div className="p-3 bg-black/60 rounded-lg font-mono text-xs text-emerald-300 break-all select-all">
              python3 instalar.py
            </div>
            <p className="text-[11px] text-slate-400">
              O instalador Python possui o pacote mestre integrado em base64: ele funciona 100% offline sem depender de curl ou redirecionamentos de rede, extrai todos os 35+ arquivos com integridade, instala o Node/npm, configura o Supabase e sincroniza o GitHub.
            </p>
          </div>

          {/* 8 Steps of the Script */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b border-slate-100">
              O que o script inteligente executa automaticamente no seu Ubuntu:
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">1</span>
                  <span>Criação da Pasta Comercio</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Cria ou acessa <code className="font-mono text-slate-800">~/comercio</code> garantindo as permissões corretas de execução.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">2</span>
                  <span>Verificação de Pacotes Ubuntu</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Detecta e instala ferramentas via apt: <code className="font-mono text-slate-800">git, curl, jq, build-essential</code>.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">3</span>
                  <span>Node.js 20 LTS & npm</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Checa a versão do Node.js; se ausente ou &lt; 18, instala o NodeSource Node.js 20 LTS automaticamente.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">4</span>
                  <span>Clonagem e Sincronização Local</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Clona o repositório informado <code className="font-mono text-slate-800">neimargomespvh/comercio</code> ou prepara a pasta.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">5</span>
                  <span>Instalação das Dependências</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Executa <code className="font-mono text-slate-800">npm install</code> instalando React, Tailwind, Supabase SDK e lucide-react.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">6</span>
                  <span>Configuração e Migração Supabase</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Gera o <code className="font-mono text-slate-800">.env.local</code>, instala o Supabase CLI e aplica a migração SQL com RLS.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">7</span>
                  <span>Bibliotecas Desktop Tauri 2 (Opcional)</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Instala <code className="font-mono text-slate-800">libwebkit2gtk-4.1-dev, libssl-dev</code> para compilar o .deb localmente.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-5 h-5 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center text-[10px] font-bold">8</span>
                  <span>Git Push para o GitHub</span>
                </div>
                <p className="text-slate-600 pl-7 text-[11px]">
                  Adiciona todos os arquivos, cria commit descritivo e envia para a branch <code className="font-mono text-slate-800">main</code>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: VISÃO GERAL */}
      {activeSection === 'overview' && (
        <div className="flex-1 overflow-y-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Laptop className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-xs text-slate-900">1. Frontend Web & Desktop</h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                React 19 + TypeScript + Vite para interface web responsiva e Tauri 2 para aplicativo desktop instalável (.deb, .AppImage, .msi, .exe) com acesso nativo a impressoras térmicas e leitor de código de barras.
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Database className="w-4 h-4 text-blue-600" />
                <h4 className="font-bold text-xs text-slate-900">2. Supabase Central Online</h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                PostgreSQL como fonte central com Row Level Security (RLS) para isolamento estrito entre empresas/filiais. Supabase Auth para perfis e RBAC. Edge Functions para regras privilegiadas.
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <RefreshCw className="w-4 h-4 text-amber-600" />
                <h4 className="font-bold text-xs text-slate-900">3. Modo Offline & Outbox</h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Banco local com fila outbox append-only. Vendas continuam normalmente durante quedas de internet; sincronização automática com chaves de idempotência e reconciliação auditada de estoque.
              </p>
            </div>
          </div>

          {/* Architecture comparison table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 font-bold text-xs text-slate-900">
              Mapeamento de Tecnologias Conforme Plano Técnico
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Camada</th>
                  <th className="py-2.5 px-4">Tecnologia</th>
                  <th className="py-2.5 px-4">Responsabilidade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">Interface Web</td>
                  <td className="py-2.5 px-4 font-mono text-emerald-700">React + TypeScript + Vite</td>
                  <td className="py-2.5 px-4 text-slate-600">ERP no navegador, responsivo e painel administrativo</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">Desktop Balcão</td>
                  <td className="py-2.5 px-4 font-mono text-emerald-700">Tauri 2 + React</td>
                  <td className="py-2.5 px-4 text-slate-600">Instalável Windows e Linux; integração com periféricos e armazenamento local</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">Dados Centralizados</td>
                  <td className="py-2.5 px-4 font-mono text-blue-700">Supabase PostgreSQL</td>
                  <td className="py-2.5 px-4 text-slate-600">Fonte central online, integridade relacional, triggers e relatórios</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">Autorização & RBAC</td>
                  <td className="py-2.5 px-4 font-mono text-blue-700">PostgreSQL RLS + RBAC</td>
                  <td className="py-2.5 px-4 text-slate-600">Isolamento obrigatório por empresa/filial e permissões por função</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">Fila Offline</td>
                  <td className="py-2.5 px-4 font-mono text-amber-700">SQLite local / Outbox Pattern</td>
                  <td className="py-2.5 px-4 text-slate-600">Fila append-only com idempotency keys e retomada após falhas de rede</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-800">Código e CI/CD</td>
                  <td className="py-2.5 px-4 font-mono text-purple-700">GitHub + Actions</td>
                  <td className="py-2.5 px-4 text-slate-600">Versionamento, testes, builds de instaladores e publicação controlada</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MONOREPO E ESTRUTURA DE PASTAS */}
      {activeSection === 'monorepo' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 overflow-y-auto space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
            <FolderTree className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-sm text-slate-900">Estrutura de Pastas Recomendada (Monorepo)</h3>
          </div>

          <pre className="p-4 bg-slate-900 text-slate-200 rounded-lg text-xs font-mono leading-relaxed overflow-x-auto">
{`comercio/
├── apps/
│   ├── web/               # React ERP web (painel retaguarda)
│   └── desktop/           # Tauri 2 desktop / PDV de balcão
├── packages/
│   ├── shared/            # tipos, validações de CNPJ/CPF, regras tributárias
│   └── ui/                # design system e componentes visuais comuns
├── supabase/
│   ├── config.toml
│   ├── migrations/        # SQL versionado com migrações RLS
│   ├── seed.sql           # dados iniciais de demonstração
│   └── functions/         # Edge Functions privilegiadas
├── desktop/
│   └── offline/           # schema SQLite, fila outbox e motor de sincronização
├── scripts/
├── .github/
│   └── workflows/         # CI/CD (lint, typecheck, builds .deb, .msi)
├── .env.example
└── README.md`}
          </pre>
        </div>
      )}

      {/* TAB 3: TAURI 2 DESKTOP */}
      {activeSection === 'desktop' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 overflow-y-auto space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
            <Laptop className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-sm text-slate-900">
              Instaladores para Windows e Linux (Tauri 2)
            </h3>
          </div>

          <p className="text-xs text-slate-600">
            O Tauri 2 oferece empacotamento nativo ultraleve (&lt; 15 MB) com baixo consumo de memória RAM, ideal para estações de PDV antigas ou modernas.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-4 bg-slate-50 border rounded-lg space-y-2">
              <div className="font-bold text-slate-900 font-sans">Compilação Linux (.deb / AppImage):</div>
              <div className="bg-slate-900 text-emerald-400 p-2.5 rounded text-[11px]">
                npm run tauri build -- --bundles deb,appimage
              </div>
              <div className="text-[11px] text-slate-600 font-sans">
                Gera pacotes compatíveis com Ubuntu, Debian, Linux Mint e distribuições baseadas em Linux.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border rounded-lg space-y-2">
              <div className="font-bold text-slate-900 font-sans">Compilação Windows (.msi / .exe):</div>
              <div className="bg-slate-900 text-emerald-400 p-2.5 rounded text-[11px]">
                npm run tauri build -- --bundles msi,nsis
              </div>
              <div className="text-[11px] text-slate-600 font-sans">
                Gera instalador executável padrão compatível com Windows 10 e Windows 11.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FASES DE DESENVOLVIMENTO */}
      {activeSection === 'phases' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 bg-slate-50 font-bold text-xs text-slate-900">
            Roteiro de 12 Fases e Critérios de Conclusão (Seção 12 do Plano)
          </div>
          <div className="overflow-y-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">Fase</th>
                  <th className="py-2.5 px-4">Entregáveis</th>
                  <th className="py-2.5 px-4">Critério de Conclusão</th>
                  <th className="py-2.5 px-4 text-center">Status no App</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">0. Descoberta</td>
                  <td className="py-2.5 px-4 text-slate-600">Auditoria repo, fluxos e fiscal</td>
                  <td className="py-2.5 px-4 text-slate-600">Escopo validado</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">1. Fundação</td>
                  <td className="py-2.5 px-4 text-slate-600">Monorepo, React, Tauri, Supabase</td>
                  <td className="py-2.5 px-4 text-slate-600">Build web e pipeline verdes</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">2. Segurança</td>
                  <td className="py-2.5 px-4 text-slate-600">Empresas, filiais, usuários, RLS</td>
                  <td className="py-2.5 px-4 text-slate-600">Isolamento entre empresas</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">3. Cadastros</td>
                  <td className="py-2.5 px-4 text-slate-600">Produtos, categorias, clientes, fornecedores</td>
                  <td className="py-2.5 px-4 text-slate-600">CRUD e busca funcionando</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">4. Estoque & Compras</td>
                  <td className="py-2.5 px-4 text-slate-600">Movimentos imutáveis, depósitos, inventário</td>
                  <td className="py-2.5 px-4 text-slate-600">Saldo reconciliável por movimentos</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">5. Vendas & PDV</td>
                  <td className="py-2.5 px-4 text-slate-600">Orçamentos, vendas, caixa, sangria, impressão</td>
                  <td className="py-2.5 px-4 text-slate-600">Venda rápida e cupom térmico</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">6. PDV Offline</td>
                  <td className="py-2.5 px-4 text-slate-600">Outbox pattern, idempotência, reconciliação</td>
                  <td className="py-2.5 px-4 text-slate-600">Queda/reconexão sem duplicidade</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">7. Financeiro</td>
                  <td className="py-2.5 px-4 text-slate-600">Pagar/receber, conciliação e DRE gerencial</td>
                  <td className="py-2.5 px-4 text-slate-600">Saldos batem com vendas</td>
                  <td className="py-2.5 px-4 text-center font-bold text-emerald-600">Concluído</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
