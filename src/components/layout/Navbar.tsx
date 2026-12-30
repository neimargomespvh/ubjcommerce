import React from 'react';
import { Branch, CashSession, UserProfile } from '../../types/erp';
import { 
  Building2, 
  Wifi, 
  WifiOff, 
  UserCheck, 
  Coins, 
  RefreshCw,
  Store,
  ChevronDown,
  LogOut
} from 'lucide-react';

interface NavbarProps {
  currentBranch: Branch;
  branches: Branch[];
  onSelectBranch: (branch: Branch) => void;
  currentUser: UserProfile;
  users: UserProfile[];
  onSelectUser: (user: UserProfile) => void;
  activeCashSession: CashSession | null;
  onOpenCashModal: () => void;
  isOnline: boolean;
  onToggleOnline: () => void;
  pendingSyncCount: number;
  onSyncClick: () => void;
  isSyncing: boolean;
  onLogout?: () => void;
  authMode?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentBranch,
  branches,
  onSelectBranch,
  currentUser,
  users,
  onSelectUser,
  activeCashSession,
  onOpenCashModal,
  isOnline,
  onToggleOnline,
  pendingSyncCount,
  onSyncClick,
  isSyncing,
  onLogout,
  authMode = 'none',
}) => {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0 z-30 sticky top-0">
      {/* Zone 1: Single text element wordmark */}
      <div className="flex items-center gap-4 shrink-0">
        <a href="#dashboard" className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Ubj<span className="text-orange-500 font-extrabold text-base">Commerce</span>
        </a>
      </div>

      {/* Zone 2: Store / Branch selector and Register status */}
      <div className="hidden lg:flex items-center gap-4 text-xs font-medium text-slate-600">
        {/* Branch Selector */}
        <div className="relative group flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-md transition-colors cursor-pointer">
          <Store className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-slate-800 font-semibold">{currentBranch.name}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          <select 
            value={currentBranch.id}
            onChange={(e) => {
              const b = branches.find(item => item.id === e.target.value);
              if (b) onSelectBranch(b);
            }}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            title="Selecionar Filial"
          >
            {branches.map(b => (
              <option key={b.id} value={b.id}>{b.name} ({b.city}/{b.state})</option>
            ))}
          </select>
        </div>

        {/* Cash Register Indicator */}
        <button
          onClick={onOpenCashModal}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
            activeCashSession 
              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' 
              : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
          }`}
          title="Gerenciar Caixa / Abertura / Sangria"
        >
          <Coins className="w-3.5 h-3.5" />
          <span>{activeCashSession ? `${activeCashSession.terminalName}: Aberto` : 'Caixa Fechado'}</span>
        </button>

        {/* User Switcher */}
        <div className="relative group flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-md cursor-pointer transition-colors">
          <UserCheck className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-slate-700 font-medium">{currentUser.name}</span>
          <span className="text-[10px] text-slate-400 uppercase tracking-wider">({currentUser.role})</span>
          <select
            data-testid="nav-user-switch"
            value={currentUser.id}
            onChange={(e) => {
              const u = users.find(item => item.id === e.target.value);
              if (u) onSelectUser(u);
            }}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            title="Trocar Operador / Usuário"
          >
            {users.map(u => (
              <option key={u.id} value={u.id}>{u.name} - {u.role}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Zone 3: 1 primary action area + Network/Offline Simulator Switch */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Network Online / Offline Simulation Toggle */}
        <button
          onClick={onToggleOnline}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
            isOnline 
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' 
              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
          }`}
          title={isOnline ? 'Conectado à nuvem. Clique para simular queda de internet (Modo Offline).' : 'Operando offline localmente. Clique para reconectar.'}
        >
          {isOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
              <span>Online (Nuvem)</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
              <span className="font-semibold">Modo Offline</span>
            </>
          )}
        </button>

        {/* Sync trigger button */}
        <button
          onClick={onSyncClick}
          disabled={isSyncing || !isOnline}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
            pendingSyncCount > 0 
              ? 'bg-amber-600 text-white hover:bg-amber-700' 
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
          title="Fila Outbox de sincronização"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>Sync</span>
          {pendingSyncCount > 0 && (
            <span className="bg-white/20 text-white px-1.5 py-0.2 rounded-full font-bold tabular-nums text-[10px]">
              {pendingSyncCount}
            </span>
          )}
        </button>
      </div>
    
      {/* Logout */}
      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          title={authMode === 'demo' ? 'Sair (modo demo)' : 'Encerrar sessão'}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Sair</span>
          {authMode === 'demo' && (
            <span className="hidden sm:inline text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">demo</span>
          )}
          {authMode === 'supabase' && (
            <span className="hidden sm:inline text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">cloud</span>
          )}
        </button>
      )}
    </header>
  );
};
