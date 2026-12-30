import React from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Receipt,
  Truck,
  Landmark,
  Users,
  FileText,
  RefreshCcw,
  Layers,
  UserCog,
  Building2,
  ScrollText,
} from 'lucide-react';
import type { UserProfile } from '../../types/erp';
import { canAccessTab } from '../../services/permissions';
import { erpStorage } from '../../services/storage';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'stock'
  | 'sales'
  | 'purchases'
  | 'financial'
  | 'customers'
  | 'fiscal'
  | 'sync'
  | 'architecture'
  | 'users'
  | 'audit'
  | 'company';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  pendingSyncCount: number;
  currentUser: UserProfile;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  pendingSyncCount,
  currentUser,
}) => {
  interface MenuItem {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    highlight?: boolean;
    badge?: number;
  }

  const matrix = erpStorage.getPermissionMatrix();

  const allItems: MenuItem[] = [
    { id: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'pos', label: 'PDV Frente de Caixa', icon: ShoppingCart, highlight: true },
    { id: 'products', label: 'Produtos & Catálogo', icon: Package },
    { id: 'stock', label: 'Estoque & Movimentos', icon: Boxes },
    { id: 'sales', label: 'Vendas & Pedidos', icon: Receipt },
    { id: 'purchases', label: 'Compras & Entrada', icon: Truck },
    { id: 'financial', label: 'Financeiro & DRE', icon: Landmark },
    { id: 'customers', label: 'Clientes & Fornecedores', icon: Users },
    { id: 'fiscal', label: 'Fiscal (NFC-e / Tributos)', icon: FileText },
    { id: 'users', label: 'Usuários & Permissões', icon: UserCog },
    { id: 'company', label: 'Empresas & Contrato', icon: Building2 },
    { id: 'audit', label: 'Dashboard Auditoria', icon: ScrollText },
    { id: 'sync', label: 'Sincronização & Supabase', icon: RefreshCcw, badge: pendingSyncCount },
    { id: 'architecture', label: 'Arquitetura & Desktop', icon: Layers },
  ];

  const menuItems = allItems.filter((item) => canAccessTab(currentUser, item.id, matrix));

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 border-r border-slate-800">
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            UbjCommerce v1.8.0
          </div>
          <div className="text-sm font-semibold text-white">Operação Comercial</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`nav-tab-${item.id}`}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : item.highlight
                    ? 'text-emerald-300 hover:bg-slate-800'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : ''}`} />
              <span className="flex-1 font-medium truncate">{item.label}</span>
              {item.badge != null && item.badge > 0 && (
                <span className="text-[10px] font-bold bg-amber-500 text-white px-1.5 py-0.5 rounded-full tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-slate-800 text-[10px] text-slate-500">
        Logado como <span className="text-slate-300 font-medium">{currentUser.name}</span>
        <br />
        Função: {currentUser.role}
      </div>
    </aside>
  );
};
