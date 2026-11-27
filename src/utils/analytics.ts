// Lightweight, privacy-friendly analytics bridge
// Works out-of-the-box with @vercel/analytics (enabled in Vercel Dashboard)
// and optionally supports Google Analytics 4 if VITE_GA_MEASUREMENT_ID is configured.

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let initialized = false;

export function initAnalytics(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const measurementId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim();

  if (measurementId && /^G-[A-Z0-9]+$/i.test(measurementId)) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      anonymize_ip: true,
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }

  window.addEventListener('appinstalled', () => {
    trackAppEvent('pwa_installed', {
      platform: /android/i.test(navigator.userAgent)
        ? 'android'
        : /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? 'ios'
        : 'desktop',
    });
  });
}

export function trackAppEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params || {});
    }
  } catch {
    // Ignore analytics errors so core app UX is never disrupted
  }
}
