import React, { useState } from 'react';
import { usePWAInstall } from '../utils/usePWAInstall';
import { Language } from '../types';
import { Download, Share, PlusSquare, X, Check, ExternalLink, Smartphone } from 'lucide-react';

interface PWAInstallBannerProps {
  language: Language;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({ language }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isApkAvailable,
    install,
    downloadApk,
    openInChrome,
  } = usePWAInstall();

  const [dismissed, setDismissed] = useState(false);
  const [guideMode, setGuideMode] = useState<'none' | 'apk' | 'inapp' | 'manual'>('none');
  const [installSuccess, setInstallSuccess] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  // Prefer direct APK download on Android when APK is hosted (works inside Messenger/Facebook without Chrome!)
  const preferDirectApk = isAndroid && isApkAvailable && (isInAppBrowser || !isInstallable);

  const handlePrimaryInstallClick = async () => {
    if (preferDirectApk) {
      downloadApk();
      setGuideMode('apk');
      return;
    }

    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallSuccess(true);
        setTimeout(() => setDismissed(true), 2500);
      }
      return;
    }

    if (isAndroid && isInAppBrowser) {
      // Jump straight to Chrome from Messenger/Facebook & display quick backup guide
      openInChrome();
      setGuideMode('inapp');
      return;
    }

    setGuideMode('manual');
  };

  const primaryLabel = () => {
    if (installSuccess) {
      return language === 'bn' ? 'ইনস্টল হয়েছে!' : 'Installed!';
    }
    if (preferDirectApk) {
      return language === 'bn' ? 'অ্যাপ ডাউনলোড ও ইনস্টল (APK)' : 'Download & Install (APK)';
    }
    if (isAndroid && isInAppBrowser) {
      return language === 'bn' ? 'Chrome-এ ওপেন করে ইনস্টল করুন' : 'Open in Chrome to Install';
    }
    return language === 'bn' ? 'ইনস্টল করুন' : 'Install App';
  };

  return (
    <>
      <div className="relative overflow-hidden rounded-[24px] bg-white dark:bg-[#171C18] text-[#141912] dark:text-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] border border-black/[0.04] dark:border-white/[0.06] animate-fadeIn">
        <button
          onClick={() => setDismissed(true)}
          className="absolute right-3 top-3 w-8 h-8 rounded-full bg-[#F6F7F4] dark:bg-white/10 hover:bg-black/5 dark:hover:bg-white/15 flex items-center justify-center text-[#6F766C] dark:text-slate-300 transition"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-9">
          <div className="w-11 h-11 rounded-full bg-[#EEF9DA] dark:bg-[#1E2B14] p-2 shrink-0 flex items-center justify-center">
            <img src="/logo.png" alt="Bike Tracker Logo" className="w-full h-full object-contain dark:invert" />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-sm leading-tight text-[#141912] dark:text-white">
              {language === 'bn' ? 'ফোনে অ্যাপ ইনস্টল করুন' : 'Install on Your Phone'}
            </h3>
            <p className="text-xs text-[#6F766C] dark:text-slate-400 mt-0.5 leading-snug">
              {preferDirectApk
                ? (language === 'bn'
                  ? 'সরাসরি Android APK ডাউনলোড করে হোম স্ক্রিন থেকেই ব্যবহার করুন।'
                  : 'Download Android APK directly for instant 1-tap access.')
                : (language === 'bn'
                  ? 'হোম স্ক্রিন থেকে সরাসরি ওয়ান-ট্যাপে অফলাইনেও ব্যবহার করুন।'
                  : 'Add to home screen for instant 1-tap offline access.')}
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          <button
            onClick={handlePrimaryInstallClick}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-[#9AE62E] hover:bg-[#8CD825] text-[#141912] font-bold text-xs shadow-sm active:scale-[0.98] transition"
          >
            {installSuccess ? (
              <Check className="w-4 h-4 stroke-[3]" />
            ) : isAndroid && isInAppBrowser && !isApkAvailable ? (
              <ExternalLink className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{primaryLabel()}</span>
          </button>

          {/* When on Android Chrome with PWA prompt AND APK is also available, offer optional APK button */}
          {isAndroid && isApkAvailable && !preferDirectApk && (
            <button
              type="button"
              onClick={() => {
                downloadApk();
                setGuideMode('apk');
              }}
              className="w-full min-h-[38px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#F6F7F4] dark:bg-white/[0.06] hover:bg-black/5 dark:hover:bg-white/10 text-[#3F4A39] dark:text-slate-200 font-semibold text-[11px] transition"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#5C9E00] dark:text-[#A3EC38]" />
              <span>{language === 'bn' ? 'অথবা সরাসরি Android APK ডাউনলোড করুন' : 'Or download Android APK directly'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Install Guide Modal (APK / Messenger / iOS / Manual) */}
      {guideMode !== 'none' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-sm rounded-[28px] bg-white dark:bg-[#171C18] border border-black/[0.06] dark:border-white/[0.08] p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#EEF9DA] dark:bg-[#1E2B14] p-1.5 flex items-center justify-center">
                  <img src="/logo.png" alt="Logo" className="w-full h-full object-contain dark:invert" />
                </div>
                <h3 className="text-sm font-bold text-[#141912] dark:text-white">
                  {guideMode === 'apk'
                    ? (language === 'bn' ? 'APK ডাউনলোড শুরু হয়েছে' : 'APK Download Started')
                    : (language === 'bn' ? 'ফোনে ইনস্টল করার নিয়ম' : 'How to Install on Phone')}
                </h3>
              </div>
              <button
                onClick={() => setGuideMode('none')}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#6F766C] hover:text-[#141912] dark:text-slate-400 dark:hover:text-white hover:bg-[#F6F7F4] dark:hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs text-[#4A5247] dark:text-slate-300">
              {guideMode === 'apk' ? (
                <>
                  <p className="font-semibold text-[#141912] dark:text-white">
                    {language === 'bn'
                      ? 'ডাউনলোড শেষ হলে নিচের ২ ধাপে ইনস্টল করুন:'
                      : 'Once downloaded, install in 2 quick steps:'}
                  </p>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <Download className="w-4 h-4 text-[#5C9E00] dark:text-[#A3EC38] shrink-0 mt-0.5" />
                    <span>
                      {language === 'bn'
                        ? '১. ফোনের নোটিফিকেশন বা Downloads থেকে Bike-Tracker.apk ফাইলটিতে ট্যাপ করুন।'
                        : '1. Tap Bike-Tracker.apk in your notifications or Downloads folder.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <Check className="w-4 h-4 text-[#5C9E00] dark:text-[#A3EC38] shrink-0 mt-0.5" />
                    <span>
                      {language === 'bn'
                        ? '২. "Install" চাপুন (প্রথমবার চাইলে "Allow from this source" অন করে দেবেন)।'
                        : '2. Tap "Install" (enable "Allow from this source" if prompted once).'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={downloadApk}
                    className="w-full py-2 text-[11px] font-bold text-[#5C9E00] dark:text-[#A3EC38] hover:underline"
                  >
                    {language === 'bn' ? 'ডাউনলোড শুরু না হলে আবার ট্যাপ করুন' : 'Tap here if download did not start'}
                  </button>
                </>
              ) : guideMode === 'inapp' ? (
                <>
                  <p className="font-semibold text-[#141912] dark:text-white">
                    {language === 'bn'
                      ? 'Messenger/Facebook ব্রাউজার থেকে ইনস্টল করতে:'
                      : 'Installing from Messenger / Facebook browser:'}
                  </p>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <span className="font-bold text-[#5C9E00] dark:text-[#A3EC38]">•••</span>
                    <span>
                      {language === 'bn'
                        ? '১. অটোমেটিক Chrome না খুললে উপরে ডানদিকের ৩-ডট (•••) মেনুতে ট্যাপ করে "Open in external browser / Chrome" সিলেক্ট করুন।'
                        : '1. If Chrome did not open automatically, tap the top-right (•••) menu and select "Open in external browser / Chrome".'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <Download className="w-4 h-4 text-[#5C9E00] dark:text-[#A3EC38] shrink-0 mt-0.5" />
                    <span>
                      {language === 'bn'
                        ? '২. Chrome-এ খোলার পর "ইনস্টল করুন" বাটনে চাপলেই অ্যাপ ইনস্টল হয়ে যাবে।'
                        : '2. Once open in Chrome, tap "Install App" for instant installation.'}
                    </span>
                  </div>
                </>
              ) : isIOS ? (
                <>
                  <p className="font-semibold text-[#141912] dark:text-white">
                    {language === 'bn'
                      ? 'iPhone / Safari ব্রাউজারে অ্যাপ ইনস্টল করতে:'
                      : 'To install on iPhone using Safari:'}
                  </p>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <Share className="w-4 h-4 text-[#5C9E00] dark:text-[#A3EC38] shrink-0 mt-0.5" />
                    <span>
                      {language === 'bn'
                        ? '১. সাফারির নিচে থাকা শেয়ার (Share) বাটনে ট্যাপ করুন।'
                        : '1. Tap the Share button in Safari.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <PlusSquare className="w-4 h-4 text-[#5C9E00] dark:text-[#A3EC38] shrink-0 mt-0.5" />
                    <span>
                      {language === 'bn'
                        ? '২. স্ক্রল করে "Add to Home Screen" (হোম স্ক্রিনে যোগ করুন) সিলেক্ট করুন।'
                        : '2. Scroll down and tap "Add to Home Screen".'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#141912] dark:text-white">
                    {language === 'bn'
                      ? 'Android / Chrome ব্রাউজারে ইনস্টল করতে:'
                      : 'To install on Android Chrome:'}
                  </p>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <span className="font-bold text-[#5C9E00] dark:text-[#A3EC38]">⋮</span>
                    <span>
                      {language === 'bn'
                        ? '১. ব্রাউজারের উপরে ডানদিকের ৩টি ডট (Menu) চাপুন।'
                        : '1. Tap the 3 dots (Menu) at top right.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F6F7F4] dark:bg-white/[0.04]">
                    <Download className="w-4 h-4 text-[#5C9E00] dark:text-[#A3EC38] shrink-0 mt-0.5" />
                    <span>
                      {language === 'bn'
                        ? '২. "Install app" অথবা "Add to Home screen" চাপুন।'
                        : '2. Select "Install app" or "Add to Home screen".'}
                    </span>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => setGuideMode('none')}
              className="mt-4 w-full min-h-[44px] py-2.5 rounded-2xl bg-[#9AE62E] hover:bg-[#8CD825] text-[#141912] font-bold text-xs shadow-sm transition"
            >
              {language === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
