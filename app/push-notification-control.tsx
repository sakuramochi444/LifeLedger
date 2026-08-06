"use client";

import { useEffect, useState } from "react";

type PushState = "checking" | "unsupported" | "idle" | "subscribed" | "denied" | "busy" | "error";

function applicationServerKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export default function PushNotificationControl() {
  const [state, setState] = useState<PushState>("checking");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (!cancelled) setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (!cancelled) setState(subscription ? "subscribed" : "idle");
    };
    void check().catch(() => { if (!cancelled) setState("error"); });
    return () => { cancelled = true; };
  }, []);

  const enable = async () => {
    setState("busy"); setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "idle");
        return;
      }
      const response = await fetch("/api/push-subscriptions", { credentials: "same-origin", cache: "no-store" });
      const config = await response.json() as { publicKey?: string; error?: string };
      if (!response.ok || !config.publicKey || config.publicKey.startsWith("__")) throw new Error(config.error || "通知鍵を取得できませんでした。");
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(config.publicKey) });
      const saved = await fetch("/api/push-subscriptions", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });
      if (!saved.ok) {
        const body = await saved.json() as { error?: string };
        throw new Error(body.error || "通知端末を登録できませんでした。");
      }
      setState("subscribed"); setMessage("この端末への通知を有効にしました。");
    } catch (error) {
      setState("error"); setMessage(error instanceof Error ? error.message : "通知を有効にできませんでした。");
    }
  };

  const disable = async () => {
    setState("busy"); setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      const endpoint = subscription?.endpoint;
      const response = await fetch(`/api/push-subscriptions${endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : ""}`, { method: "DELETE", credentials: "same-origin" });
      if (!response.ok) throw new Error("通知端末を解除できませんでした。");
      if (subscription) await subscription.unsubscribe();
      setState("idle"); setMessage("この端末への通知を停止しました。");
    } catch (error) {
      setState("error"); setMessage(error instanceof Error ? error.message : "通知を停止できませんでした。");
    }
  };

  const copy = state === "subscribed" ? "アプリを閉じていても、この端末へ通知します"
    : state === "denied" ? "ブラウザ・端末設定で通知が拒否されています"
      : state === "unsupported" ? "このブラウザはWeb Pushに対応していません"
        : "請求予定と週間サマリーを端末へ届けます";

  return <div className="setting-field push-control"><span>プッシュ通知<small>{copy}</small></span><div><b className={`push-status ${state}`}>{state === "subscribed" ? "有効" : state === "checking" ? "確認中" : "無効"}</b>{state !== "unsupported" && state !== "denied" && <button type="button" disabled={state === "checking" || state === "busy"} onClick={() => void (state === "subscribed" ? disable() : enable())}>{state === "busy" ? "処理中…" : state === "subscribed" ? "この端末で停止" : "この端末で有効化"}</button>}</div>{message && <p role="status">{message}</p>}</div>;
}
