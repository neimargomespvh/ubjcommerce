import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './pwa';
import { erpStorage } from './services/storage';
import { syncEngine } from './services/syncEngine';

registerServiceWorker();

/** Hooks só em desenvolvimento — usados pelos testes E2E Playwright */
if (import.meta.env.DEV) {
  (window as unknown as { __erpStorage: typeof erpStorage }).__erpStorage = erpStorage;
  (window as unknown as { __syncEngine: typeof syncEngine }).__syncEngine = syncEngine;
}

createRoot(document.getElementById('root')!).render(<App />);
