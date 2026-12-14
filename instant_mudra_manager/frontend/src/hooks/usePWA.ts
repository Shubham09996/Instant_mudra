import { useState, useEffect, useCallback } from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PWAState {
  isInstallable: boolean;
  isInstalled: boolean;
  isOnline: boolean;
  hasUpdate: boolean;
  registration: ServiceWorkerRegistration | null;
  installApp: () => Promise<boolean>;
  updateApp: () => void;
  cacheInfo: { count: number; name: string } | null;
  refreshCacheInfo: () => Promise<void>;
}

export function usePWA(): PWAState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [cacheInfo, setCacheInfo] = useState<{ count: number; name: string } | null>(null);

  // Check if running in standalone PWA mode (desktop or mobile)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes("android-app://");

    setIsInstalled(isStandalone);

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const handleChange = (e: MediaQueryListEvent) => setIsInstalled(e.matches);
    mediaQuery.addEventListener("change", handleChange);

    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  // Online / Offline tracking
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Listen for beforeinstallprompt event
  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setDeferredPrompt(null);
      console.log("[PWA] App successfully installed to device!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Register Service Worker
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    // Detect base URL for subfolder deployments (e.g. /MANAGERPANEL/ or root)
    const swUrl = "./sw.js";

    navigator.serviceWorker
      .register(swUrl, { scope: "./" })
      .then((reg) => {
        setRegistration(reg);

        // Check for updates
        reg.onupdatefound = () => {
          const installingWorker = reg.installing;
          if (!installingWorker) return;

          installingWorker.onstatechange = () => {
            if (installingWorker.state === "installed") {
              if (navigator.serviceWorker.controller) {
                setHasUpdate(true);
              }
            }
          };
        };
      })
      .catch((err) => {
        console.log("[PWA] Service Worker registration note:", err);
      });
  }, []);

  // Calculate Cache information
  const refreshCacheInfo = useCallback(async () => {
    if (typeof window === "undefined" || !("caches" in window)) return;
    try {
      const keys = await caches.keys();
      if (keys.length > 0) {
        const cacheName = keys[0];
        const cache = await caches.open(cacheName);
        const reqs = await cache.keys();
        setCacheInfo({ count: reqs.length, name: cacheName });
      }
    } catch (e) {
      console.warn("Failed to read cache info:", e);
    }
  }, []);

  useEffect(() => {
    refreshCacheInfo();
  }, [refreshCacheInfo]);

  // Trigger Native Install Prompt
  const installApp = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) {
      // If native prompt is not yet triggered by browser, show guidance
      return false;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
        setIsInstallable(false);
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch (err) {
      console.error("[PWA] Error triggering install prompt:", err);
      return false;
    }
  }, [deferredPrompt]);

  // Update App to latest version
  const updateApp = useCallback(() => {
    if (registration?.waiting) {
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
    }
    window.location.reload();
  }, [registration]);

  return {
    isInstallable,
    isInstalled,
    isOnline,
    hasUpdate,
    registration,
    installApp,
    updateApp,
    cacheInfo,
    refreshCacheInfo,
  };
}

export default usePWA;
