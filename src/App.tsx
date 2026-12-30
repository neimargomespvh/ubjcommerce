import React, { useState, useEffect, useCallback } from 'react';
import {
  Branch,
  UserProfile,
  CashSession,
  Sale,
  Product,
  Company,
  OutboxEvent,
} from './types/erp';
import { erpStorage } from './services/storage';
import { syncEngine } from './services/syncEngine';
import { authService } from './services/authService';
import { Navbar } from './components/layout/Navbar';
import { Sidebar, NavTab } from './components/layout/Sidebar';
import { ExecutiveDashboard } from './components/dashboard/ExecutiveDashboard';
import { PointOfSale } from './components/pos/PointOfSale';
import { ProductList } from './components/products/ProductList';
import { StockManagement } from './components/stock/StockManagement';
import { SalesOrders } from './components/sales/SalesOrders';
import { PurchasesModule } from './components/purchases/PurchasesModule';
import { FinancialModule } from './components/financial/FinancialModule';
import { CustomerSupplierModule } from './components/customers/CustomerSupplierModule';
import { FiscalModule } from './components/fiscal/FiscalModule';
import { SyncCenter } from './components/sync/SyncCenter';
import { ArchitecturePlanViewer } from './components/architecture/ArchitecturePlanViewer';
import { CashRegisterModal } from './components/pos/CashRegisterModal';
import { LoginScreen } from './components/auth/LoginScreen';
import { OnboardingWizard } from './components/onboarding/OnboardingWizard';
import { InstallPrompt } from './components/pwa/InstallPrompt';
import { UsersPermissionsModule } from './components/users/UsersPermissionsModule';
import { AuditLogsModule } from './components/audit/AuditLogsModule';
import { canAccessTab } from './services/permissions';
import {
  getLicenseStatusMerged,
  refreshLicenseFromServer,
} from './services/licenseService';
import { CompanyContractModule } from './components/company/CompanyContractModule';
import { LicenseBanner } from './components/company/LicenseBanner';
import { LicenseBlockScreen } from './components/company/LicenseBlockScreen';

type BootStatus = 'booting' | 'login' | 'ready';

export default function App() {
  const [boot, setBoot] = useState<BootStatus>('booting');
  const [licenseTick, setLicenseTick] = useState(0);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activeCashSession, setActiveCashSession] = useState<CashSession | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [outbox, setOutbox] = useState<OutboxEvent[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authMode, setAuthMode] = useState<string>('none');

  const refreshAllState = useCallback(() => {
    setCurrentBranch(erpStorage.getCurrentBranch());
    setBranches(erpStorage.getBranches());
    setCurrentUser(erpStorage.getCurrentUser());
    setUsers(erpStorage.getUsers());
    setActiveCashSession(erpStorage.getActiveCashSession());
    setIsOnline(erpStorage.isOnline());
    setOutbox(erpStorage.getOutbox());
    setSales(erpStorage.getSales());
    setProducts(erpStorage.getProducts());
    setCompanies(erpStorage.getCompanies());
  }, []);

  useEffect(() => {
    let unsubAuth: (() => void) | undefined;
    let unsubSync: (() => void) | undefined;

    (async () => {
      await erpStorage.ready();
      const auth = await authService.init();
      unsubAuth = authService.subscribe((st) => {
        setAuthMode(st.mode);
        if (st.profile) {
          setCurrentUser(st.profile);
          refreshAllState();
          setShowOnboarding(!erpStorage.isOnboardingDone()); setBoot('ready');
        } else if (!st.loading) {
          setBoot('login');
        }
      });
      unsubSync = syncEngine.subscribe(() => refreshAllState());

      if (auth.profile) {
        refreshAllState();
        setShowOnboarding(!erpStorage.isOnboardingDone()); setBoot('ready');
      } else {
        refreshAllState();
        setBoot('login');
      }
    })();

    return () => {
      unsubAuth?.();
      unsubSync?.();
    };
  }, [refreshAllState]);

  const handleSelectBranch = (branch: Branch) => {
    erpStorage.setCurrentBranch(branch);
    setCurrentBranch(branch);
    setActiveCashSession(erpStorage.getActiveCashSession());
  };

  const handleSelectUser = (user: UserProfile) => {
    erpStorage.setCurrentUser(user);
    setCurrentUser(user);
  };

  const handleToggleOnline = () => {
    const nextStatus = !isOnline;
    erpStorage.setOnlineStatus(nextStatus);
    setIsOnline(nextStatus);
    if (nextStatus) {
      void syncEngine.processOutbox();
    }
  };

  const handleSyncClick = async () => {
    setIsSyncing(true);
    await syncEngine.processOutbox();
    setIsSyncing(false);
    refreshAllState();
  };


  // Se a aba atual ficou bloqueada (ex.: troca de usuário), volta para a primeira permitida
  useEffect(() => {
    if (boot !== 'ready' || !currentUser) return;
    const matrix = erpStorage.getPermissionMatrix();
    if (!canAccessTab(currentUser, activeTab, matrix)) {
      const order: NavTab[] = [
        'dashboard', 'pos', 'products', 'stock', 'sales', 'purchases',
        'financial', 'customers', 'fiscal', 'users', 'company', 'audit', 'sync', 'architecture',
      ];
      const next = order.find((t) => canAccessTab(currentUser, t, matrix));
      if (next) setActiveTab(next);
    }
  }, [boot, currentUser, activeTab]);

  const handleSelectTab = (tab: NavTab) => {
    const matrix = erpStorage.getPermissionMatrix();
    if (!canAccessTab(currentUser, tab, matrix)) {
      return;
    }
    setActiveTab(tab);
  };

  const handleLogout = async () => {
    await authService.signOut();
    setBoot('login');
  };

  const pendingSyncCount = outbox.filter(
    (e) => e.status === 'pending' || e.status === 'failed'
  ).length;

  useEffect(() => {
    if (boot !== 'ready') return;
    let cancelled = false;
    (async () => {
      await refreshLicenseFromServer(erpStorage.getCompanies()[0]);
      if (!cancelled) setLicenseTick((n) => n + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [boot]);

  if (boot === 'booting') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-300">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm">Carregando IndexedDB e sessão…</p>
        </div>
      </div>
    );
  }


  if (boot === 'ready' && currentUser && showOnboarding) {
    return (
      <OnboardingWizard
        onFinished={() => {
          setShowOnboarding(false);
          refreshAllState();
        }}
      />
    );
  }

  if (boot === 'login' || !currentUser || !currentBranch) {
    return <LoginScreen onAuthenticated={() => { refreshAllState(); setShowOnboarding(!erpStorage.isOnboardingDone()); setBoot('ready'); }} />;
  }

  const license = getLicenseStatusMerged(companies[0] || erpStorage.getCompanies()[0]);
  void licenseTick; // força re-render após check servidor
  // Bloqueio no vencimento: demais usuários parados; Master pode renovar na tela de bloqueio
  if (license.level === 'blocked' && currentUser.role !== 'owner') {
    return (
      <LicenseBlockScreen
        status={license}
        currentUser={currentUser}
        onRenewed={() => { refreshAllState(); }}
        onLogout={handleLogout}
      />
    );
  }
  if (license.level === 'blocked' && currentUser.role === 'owner' && activeTab !== 'company') {
    // Master também vê bloqueio, mas com formulário de renovação (não entra no app até renovar)
    // Exceto se for só para renovar — tela dedicada
    return (
      <LicenseBlockScreen
        status={license}
        currentUser={currentUser}
        onRenewed={() => { refreshAllState(); setActiveTab('company'); }}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="flex flex-col h-screen bg-slate-50 overflow-hidden">
      <LicenseBanner status={license} onManage={() => setActiveTab('company')} />
      <Navbar
        currentBranch={currentBranch}
        branches={branches}
        currentUser={currentUser}
        users={users}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        isSyncing={isSyncing}
        activeCashSession={activeCashSession}
        onSelectBranch={handleSelectBranch}
        onSelectUser={handleSelectUser}
        onToggleOnline={handleToggleOnline}
        onSyncClick={handleSyncClick}
        onOpenCashModal={() => setIsCashModalOpen(true)}
        onLogout={handleLogout}
        authMode={authMode}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          pendingSyncCount={pendingSyncCount}
          currentUser={currentUser}
        />

        <main className="flex-1 overflow-hidden flex flex-col">
          {activeTab === 'dashboard' && (
            <ExecutiveDashboard
              branch={currentBranch}
              sales={sales}
              products={products}
              activeSession={activeCashSession}
              outbox={outbox}
              isOnline={isOnline}
              onNavigate={setActiveTab}
              onOpenCashModal={() => setIsCashModalOpen(true)}
            />
          )}

          {activeTab === 'pos' && (
            <PointOfSale
              branch={currentBranch}
              user={currentUser}
              activeSession={activeCashSession}
              onOpenCashModal={() => setIsCashModalOpen(true)}
              isOnline={isOnline}
            />
          )}

          {activeTab === 'products' && (
            <ProductList branch={currentBranch} onRefreshPOS={refreshAllState} />
          )}

          {activeTab === 'stock' && (
            <StockManagement branch={currentBranch} branches={branches} />
          )}

          {activeTab === 'sales' && (
            <SalesOrders branch={currentBranch} company={companies[0]} />
          )}

          {activeTab === 'purchases' && (
            <PurchasesModule branch={currentBranch} onRefreshStock={refreshAllState} />
          )}

          {activeTab === 'financial' && <FinancialModule branch={currentBranch} />}

          {activeTab === 'customers' && <CustomerSupplierModule branch={currentBranch} />}

          {activeTab === 'fiscal' && (
            <FiscalModule company={companies[0]} branch={currentBranch} />
          )}

          {activeTab === 'audit' && currentUser && (
            <AuditLogsModule currentUser={currentUser} />
          )}

          {activeTab === 'users' && currentUser && (
            <UsersPermissionsModule
              currentUser={currentUser}
              branch={currentBranch}
              onUsersChanged={refreshAllState}
            />
          )}

          {activeTab === 'company' && currentUser && (
            <CompanyContractModule
              currentUser={currentUser}
              onChanged={refreshAllState}
            />
          )}

          {activeTab === 'sync' && (
            <SyncCenter isOnline={isOnline} onToggleOnline={handleToggleOnline} />
          )}

          {activeTab === 'architecture' && <ArchitecturePlanViewer />}
        </main>
      </div>

      {isCashModalOpen && (
        <CashRegisterModal
          branch={currentBranch}
          user={currentUser}
          session={activeCashSession}
          onClose={() => setIsCashModalOpen(false)}
          onSessionUpdated={refreshAllState}
        />
      )}

      <InstallPrompt />
    </div>
  );
}
