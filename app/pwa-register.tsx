"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export default function PwaRegister() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const register = () => {
        void navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
      };

      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
    }

    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const isiOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const dismissed = sessionStorage.getItem("lifeledger-install-dismissed") === "1";
    const iosHelpTimer = window.setTimeout(
      () => setShowIosHelp(isiOS && !standalone && !dismissed),
      0,
    );

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      if (!dismissed) setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setShowIosHelp(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(iosHelpTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    sessionStorage.setItem("lifeledger-install-dismissed", "1");
    setInstallPrompt(null);
    setShowIosHelp(false);
  };

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  if (!installPrompt && !showIosHelp) return null;

  return (
    <aside className="pwa-install" aria-label="アプリのインストール案内">
      <Image src="/icons/icon-192.png" alt="" width={44} height={44} priority />
      <div>
        <strong>LifeLedgerをホーム画面へ</strong>
        <span>{showIosHelp ? "共有メニューから「ホーム画面に追加」を選択" : "アプリのようにすぐ起動できます"}</span>
      </div>
      {installPrompt && <button className="pwa-install-action" type="button" onClick={() => void install()}>追加</button>}
      <button className="pwa-install-close" type="button" aria-label="インストール案内を閉じる" onClick={dismiss}>×</button>
    </aside>
  );
}
