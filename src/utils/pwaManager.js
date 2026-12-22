import { registerSW } from 'virtual:pwa-register';

const CURRENT_APP_VERSION =
  typeof __APP_BUILD_VERSION__ !== 'undefined' ? String(__APP_BUILD_VERSION__) : '';

function detectInstalledState() {
  if (typeof window === 'undefined') return false;
  try {
    const isStandaloneMedia =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches;
    const isIOSStandalone = window.navigator.standalone === true;
    const isAndroidTWA = document.referrer.includes('android-app://');
    return isStandaloneMedia || isIOSStandalone || isAndroidTWA;
  } catch {
    return false;
  }
}

function detectPlatform() {
  if (typeof window === 'undefined' || !window.navigator) {
    return { isIOS: false, isAndroid: false, isInAppBrowser: false };
  }
  const ua = window.navigator.userAgent || '';
  const lower = ua.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(lower) || (lower.includes('macintosh') && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(lower);
  const isInAppBrowser =
    /fban|fbav|instagram|whatsapp|telegram|line\/|micromessenger|wv\)/.test(lower) ||
    (isAndroid && /; wv\)/.test(lower));
  return { isIOS, isAndroid, isInAppBrowser };
}

const platform = detectPlatform();

const state = {
  deferredPrompt: typeof window !== 'undefined' ? window.__EQH_PWA_PROMPT || null : null,
  isInstalled: detectInstalledState(),
  isIOS: platform.isIOS,
  isAndroid: platform.isAndroid,
  isInAppBrowser: platform.isInAppBrowser,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  updateAvailable: false,
  updating: false,
  checkingUpdate: false,
  updateCheckMessage: '',
  currentVersion: CURRENT_APP_VERSION,
  latestVersion: CURRENT_APP_VERSION
};

const listeners = new Set();
let initialized = false;
let swRegistration = null;
let updateSWFn = null;
let isReloadingForUpdate = false;
let userTriggeredUpdate = false;

function notify() {
  const snapshot = getPWASnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber failure
    }
  });
}

function markUpdateAvailable(latestVersion = '') {
  const changed = !state.updateAvailable || (latestVersion && latestVersion !== state.latestVersion);
  state.updateAvailable = true;
  if (latestVersion) {
    state.latestVersion = latestVersion;
  }
  state.updateCheckMessage = 'New app version available';
  if (changed) {
    notify();
  }
}

/**
 * Fetches /version.json directly from the network (no-store) so updates are
 * detected even when a browser/webview doesn't run a Service Worker.
 */
async function checkRemoteVersionManifest() {
  if (typeof window === 'undefined' || !navigator.onLine || !CURRENT_APP_VERSION) {
    return false;
  }
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' }
    });
    if (!res.ok) return false;
    const data = await res.json();
    const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
    if (remoteVersion && remoteVersion !== CURRENT_APP_VERSION) {
      markUpdateAvailable(remoteVersion);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getPWASnapshot() {
  return {
    isInstallable: !!state.deferredPrompt,
    isInstalled: state.isInstalled,
    isIOS: state.isIOS,
    isAndroid: state.isAndroid,
    isInAppBrowser: state.isInAppBrowser,
    isOnline: state.isOnline,
    updateAvailable: state.updateAvailable,
    updating: state.updating,
    checkingUpdate: state.checkingUpdate,
    updateCheckMessage: state.updateCheckMessage,
    currentVersion: state.currentVersion,
    latestVersion: state.latestVersion,
    deferredPrompt: state.deferredPrompt
  };
}

export function subscribePWA(listener) {
  initPWAManager();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function triggerPWAInstall() {
  const promptEvent = state.deferredPrompt || (typeof window !== 'undefined' ? window.__EQH_PWA_PROMPT : null);
  if (!promptEvent) return false;
  try {
    await promptEvent.prompt();
    const choiceResult = await promptEvent.userChoice;
    if (choiceResult && choiceResult.outcome === 'accepted') {
      state.isInstalled = true;
      state.deferredPrompt = null;
      if (typeof window !== 'undefined') window.__EQH_PWA_PROMPT = null;
      notify();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function applyPWAUpdate() {
  if (isReloadingForUpdate) return;
  userTriggeredUpdate = true;
  state.updating = true;
  notify();

  // Clear outdated runtime caches so the reloaded page fetches the newest assets
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cacheKeys = await window.caches.keys();
      await Promise.all(
        cacheKeys
          .filter((key) => key.startsWith('workbox-precache') || key.includes('app-images') || key.includes('html'))
          .map((key) => window.caches.delete(key).catch(() => false))
      );
    }
  } catch {
    // non-fatal
  }

  try {
    if (typeof updateSWFn === 'function') {
      await updateSWFn(true);
    } else if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  } catch {
    // fallback reload below
  }

  if (!isReloadingForUpdate && typeof window !== 'undefined') {
    isReloadingForUpdate = true;
    // Brief delay lets waiting worker activate before reload
    window.setTimeout(() => {
      window.location.reload();
    }, 150);
  }
}

export async function checkForPWAUpdate() {
  if (state.checkingUpdate) return state.updateAvailable;
  state.checkingUpdate = true;
  state.updateCheckMessage = '';
  notify();
  try {
    let found = false;

    if (swRegistration?.update) {
      await swRegistration.update().catch(() => {});
      if (swRegistration.waiting) {
        markUpdateAvailable();
        found = true;
      }
    }

    const remoteNewer = await checkRemoteVersionManifest();
    if (remoteNewer) {
      found = true;
    }

    if (!found && !state.updateAvailable) {
      state.updateCheckMessage = navigator.onLine
        ? 'You are on the latest version'
        : 'Connect to internet to check updates';
    }
    return state.updateAvailable;
  } catch {
    state.updateCheckMessage = 'Could not check updates right now';
    return false;
  } finally {
    state.checkingUpdate = false;
    notify();
  }
}

export function initPWAManager() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Sync any early prompt captured before React booted
  if (window.__EQH_PWA_PROMPT && !state.deferredPrompt) {
    state.deferredPrompt = window.__EQH_PWA_PROMPT;
  }

  const syncPromptFromWindow = () => {
    state.deferredPrompt = window.__EQH_PWA_PROMPT || null;
    notify();
  };

  const handleBeforeInstallPrompt = (e) => {
    e.preventDefault();
    window.__EQH_PWA_PROMPT = e;
    state.deferredPrompt = e;
    notify();
  };

  const handleAppInstalled = () => {
    window.__EQH_PWA_PROMPT = null;
    state.deferredPrompt = null;
    state.isInstalled = true;
    notify();
  };

  const runSilentUpdateCheck = () => {
    if (!navigator.onLine) return;
    swRegistration?.update?.().catch(() => {});
    checkRemoteVersionManifest().catch(() => {});
  };

  const handleOnline = () => {
    state.isOnline = true;
    notify();
    runSilentUpdateCheck();
  };

  const handleOffline = () => {
    state.isOnline = false;
    notify();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('eqh:pwa-prompt-ready', syncPromptFromWindow);
  window.addEventListener('appinstalled', handleAppInstalled);
  window.addEventListener('eqh:pwa-installed', handleAppInstalled);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Check for new build version shortly after load, every 5 mins, and on tab/app resume
  window.setTimeout(() => {
    if (!import.meta.env?.DEV) {
      checkRemoteVersionManifest().catch(() => {});
    }
  }, 4000);

  window.setInterval(() => {
    if (!import.meta.env?.DEV && navigator.onLine) {
      runSilentUpdateCheck();
    }
  }, 5 * 60 * 1000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !import.meta.env?.DEV && navigator.onLine) {
      runSilentUpdateCheck();
    }
  });

  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => {
      state.isInstalled = detectInstalledState();
      notify();
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onDisplayChange);
    }
  } catch {
    // ignore older Safari matchMedia
  }

  // Register Service Worker & background update checker for installed mobile/desktop apps
  if ('serviceWorker' in navigator) {
    if (import.meta.env?.DEV) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          regs.forEach((reg) => {
            const url = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
            if (url.includes('dev-sw.js')) {
              reg.unregister().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
    let hadController = !!navigator.serviceWorker.controller;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (userTriggeredUpdate && !isReloadingForUpdate) {
        isReloadingForUpdate = true;
        window.location.reload();
        return;
      }
      // Show update notification instead of silently force-reloading mid-session
      markUpdateAvailable();
    });

    if (!import.meta.env?.DEV) {
      try {
        updateSWFn = registerSW({
          immediate: true,
          onNeedRefresh() {
            markUpdateAvailable();
          },
          onOfflineReady() {
            notify();
          },
          onRegisteredSW(_swUrl, registration) {
            if (!registration) return;
            swRegistration = registration;
            if (registration.waiting) {
              markUpdateAvailable();
            }
            registration.addEventListener('updatefound', () => {
              const installing = registration.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  markUpdateAvailable();
                }
              });
            });
          },
          onRegisterError() {
            // ignore SW registration failure in restricted environments
          }
        });
      } catch {
        // ignore if virtual:pwa-register is stubbed
      }
    }
  }
}
