import { useEffect, useState, useCallback } from 'react';
import { trackAppEvent } from './analytics';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const LOCAL_APK_CANDIDATES = [
  '/bike-tracker.apk',
  '/Bike%20Tracker.apk',
  '/Bike-Tracker.apk',
];

function getConfiguredApkUrl(): string | null {
  const envUrl = (import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined)?.trim();
  if (envUrl && (/^https?:\/\//i.test(envUrl) || envUrl.startsWith('/'))) {
    return envUrl;
  }
  return null;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [apkUrl, setApkUrl] = useState<string | null>(() => getConfiguredApkUrl());

  useEffect(() => {
    // Detect standalone / installed PWA or TWA mode
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.startsWith('android-app://');
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent || '';
    const uaLower = ua.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(uaLower);
    const androidDevice = /android/.test(uaLower);
    // Detect Facebook, Messenger, Instagram, WhatsApp, LINE, TikTok in-app WebViews
    const inApp = /fban|fbav|fb_iab|messenger|instagram|musical_ly|bytedancewebview|line\/|micromessenger/i.test(
      ua
    );

    setIsIOS(iosDevice);
    setIsAndroid(androidDevice);
    setIsInAppBrowser(inApp);

    // If no external VITE_APK_DOWNLOAD_URL is configured, check if a local APK exists in public/
    const envApk = getConfiguredApkUrl();
    if (!envApk && !isStandalone && !iosDevice) {
      let cancelled = false;
      (async () => {
        for (const candidate of LOCAL_APK_CANDIDATES) {
          if (cancelled) return;
          try {
            const res = await fetch(candidate, { method: 'HEAD', cache: 'no-store' });
            if (!res.ok) continue;
            const contentType = (res.headers.get('content-type') || '').toLowerCase();
            const contentLength = Number(res.headers.get('content-length') || '0');
            // Reject HTML pages or suspiciously tiny (<100 KB) fallback files
            if (contentType.includes('text/html')) continue;
            if (contentLength > 0 && contentLength < 100_000) continue;
            if (!cancelled) setApkUrl(candidate);
            return;
          } catch {
            // Try next candidate
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const downloadApk = useCallback(() => {
    if (!apkUrl) return false;
    trackAppEvent('apk_downloaded', {
      source: isInAppBrowser ? 'in_app_browser' : 'browser',
    });
    const link = document.createElement('a');
    link.href = apkUrl;
    link.setAttribute('download', 'Bike-Tracker.apk');
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }, [apkUrl, isInAppBrowser]);

  const openInChrome = useCallback(() => {
    if (typeof window === 'undefined') return;
    trackAppEvent('open_in_chrome_tapped', {
      source: isInAppBrowser ? 'in_app_browser' : 'browser',
    });
    const hostAndPath = `${window.location.host}${window.location.pathname}${window.location.search}`;
    const scheme = window.location.protocol.replace(':', '') || 'https';
    const intentUrl = `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;end`;
    window.location.href = intentUrl;
  }, [isInAppBrowser]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    apkUrl,
    isApkAvailable: !!apkUrl,
    install,
    downloadApk,
    openInChrome,
  };
}
