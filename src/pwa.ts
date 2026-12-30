/**
 * Registro do Service Worker e helpers de instalação PWA.
 */
export type PwaInstallState = {
  canInstall: boolean;
  isStandalone: boolean;
  updateAvailable: boolean;
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<(s: PwaInstallState) => void>();

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function emit(extra: Partial<PwaInstallState> = {}) {
  const state: PwaInstallState = {
    canInstall: Boolean(deferredPrompt),
    isStandalone: isStandalone(),
    updateAvailable: false,
    ...extra,
  };
  listeners.forEach((fn) => fn(state));
}

export function getPwaState(): PwaInstallState {
  return {
    canInstall: Boolean(deferredPrompt),
    isStandalone: isStandalone(),
    updateAvailable: false,
  };
}

export function onPwaStateChange(fn: (s: PwaInstallState) => void): () => void {
  listeners.add(fn);
  fn(getPwaState());
  return () => listeners.delete(fn);
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  await deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  emit();
  return outcome;
}

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              emit({ updateAvailable: true });
            }
          });
        });
      })
      .catch((err) => console.warn('[pwa] SW register failed:', err));
  });
}
