import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Analytics } from '@vercel/analytics/react';
import App from './App.tsx';
import { initAnalytics } from './utils/analytics';
import './index.css';

// Google Maps Platform Tier-1 runtime quota / auth failure detector (Case A Demo Key)
(window as Window & { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <Analytics />
  </>
);

// Initialize optional GA4 & PWA install event tracking
initAnalytics();

// Register Workbox Service Worker seamlessly for PWA installability, icon updates & offline caching
if (import.meta.env.PROD) {
  registerSW({ immediate: true });
}

