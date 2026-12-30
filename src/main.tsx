import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './pwa';
import { erpStorage } from './services/storage';
import { syncEngine } from './services/syncEngine';
import * as fiscal from './services/sefazNfceService';
import * as license from './services/licenseService';
import * as permissions from './services/permissions';

registerServiceWorker();

/** Hooks só em desenvolvimento — usados pelos testes E2E Playwright */
if (import.meta.env.DEV) {
  const w = window as unknown as Record<string, unknown>;
  w.__erpStorage = erpStorage;
  w.__syncEngine = syncEngine;
  w.__fiscal = {
    saveFiscalGatewayConfig: fiscal.saveFiscalGatewayConfig,
    getFiscalGatewayConfig: fiscal.getFiscalGatewayConfig,
    emitNfceForSale: fiscal.emitNfceForSale,
  };
  w.__license = {
    generateProductKey: license.generateProductKey,
    parseProductKey: license.parseProductKey,
    activateProductKey: license.activateProductKey,
    getLicenseStatus: license.getLicenseStatus,
  };
  w.__permissions = {
    can: permissions.can,
    canAccessTab: permissions.canAccessTab,
    DEFAULT_PERMISSION_MATRIX: permissions.DEFAULT_PERMISSION_MATRIX,
  };
}

createRoot(document.getElementById('root')!).render(<App />);
