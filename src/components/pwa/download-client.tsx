"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Globe,
  Laptop,
  MonitorDown,
  Smartphone,
  TabletSmartphone,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function DownloadClient() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installMessage, setInstallMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallMessage("Mera Vyapar app has been installed on your device!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) {
      setInstallMessage(
        "Use your browser's address bar Install icon (Chrome/Edge) or Share → Add to Home Screen (iPhone/Android) to install."
      );
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setIsInstalled(true);
      setInstallMessage("Installing Mera Vyapar app...");
    }
    setDeferredPrompt(null);
  }

  return (
    <div className="space-y-12">
      {/* Primary Hero Card */}
      <div className="rounded-3xl border border-[#EAECF0] dark:border-slate-800 bg-gradient-to-br from-[#F4F8FF] via-white to-[#EEF4FF] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 p-7 sm:p-10 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1FF] dark:bg-blue-950/60 px-3.5 py-1 text-xs font-semibold text-[#3478F6]">
              <MonitorDown className="h-3.5 w-3.5" />
              Progressive Web App (PWA) &amp; Multi-Device Access
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171C31] dark:text-slate-100">
              Install Mera Vyapar on Windows, Mac, Android &amp; iOS
            </h1>
            <p className="text-sm sm:text-base text-[#475467] dark:text-slate-300 leading-relaxed">
              Run Mera Vyapar like a native desktop or mobile app with full-screen counter billing, instant launch from your Start Menu or Home Screen, and automatic cloud updates.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
            {isInstalled ? (
              <div className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-6 py-3.5 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                App Already Installed
              </div>
            ) : (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#2563EB] transition cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {deferredPrompt ? "Install Mera Vyapar App Now" : "Install App (PWA)"}
              </button>
            )}
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-3 text-sm font-semibold text-[#171C31] dark:text-slate-100 hover:bg-[#F9FAFB] dark:hover:bg-slate-800 transition"
            >
              <Globe className="h-4 w-4" />
              Open Web App
            </Link>
          </div>
        </div>

        {installMessage && (
          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 dark:border-blue-900/50 dark:bg-blue-950/40 px-4 py-3 text-xs font-medium text-blue-900 dark:text-blue-200">
            {installMessage}
          </div>
        )}
      </div>

      {/* Platform Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 shadow-xs">
          <div className="h-11 w-11 rounded-2xl bg-[#EAF1FF] dark:bg-blue-950/60 text-[#3478F6] flex items-center justify-center">
            <Laptop className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-[#171C31] dark:text-slate-100">
            Windows &amp; macOS Desktop
          </h2>
          <p className="text-xs text-[#667085] dark:text-slate-400 leading-relaxed">
            Install via Google Chrome or Microsoft Edge for a dedicated desktop window with taskbar shortcut and fast F2/F4 counter billing.
          </p>
          <ol className="text-xs text-[#344054] dark:text-slate-300 space-y-1.5 list-decimal list-inside pt-1">
            <li>Click <strong>Install App (PWA)</strong> above or the Install icon in the address bar.</li>
            <li>Confirm <strong>Install</strong> to pin Mera Vyapar to Start Menu / Dock.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 shadow-xs">
          <div className="h-11 w-11 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#10B981] flex items-center justify-center">
            <Smartphone className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-[#171C31] dark:text-slate-100">
            Android Mobile &amp; Tablet
          </h2>
          <p className="text-xs text-[#667085] dark:text-slate-400 leading-relaxed">
            No APK sideloading needed. Install directly from Chrome on Android for instant full-screen mobile billing and stock checks.
          </p>
          <ol className="text-xs text-[#344054] dark:text-slate-300 space-y-1.5 list-decimal list-inside pt-1">
            <li>Open this page in <strong>Google Chrome</strong> on Android.</li>
            <li>Tap <strong>Install App (PWA)</strong> or menu <strong>⋮ → Install app</strong>.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 shadow-xs">
          <div className="h-11 w-11 rounded-2xl bg-[#F5F0FF] dark:bg-purple-950/60 text-[#8B5CF6] flex items-center justify-center">
            <TabletSmartphone className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-[#171C31] dark:text-slate-100">
            iPhone &amp; iPad (iOS)
          </h2>
          <p className="text-xs text-[#667085] dark:text-slate-400 leading-relaxed">
            Add Mera Vyapar to your iPhone or iPad Home Screen via Safari for an app-like full-screen workspace.
          </p>
          <ol className="text-xs text-[#344054] dark:text-slate-300 space-y-1.5 list-decimal list-inside pt-1">
            <li>Open Mera Vyapar in <strong>Safari</strong>.</li>
            <li>Tap the <strong>Share</strong> icon and select <strong>Add to Home Screen</strong>.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
