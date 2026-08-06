import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "lifeledger-app.fey-skunk-6159.chatgpt.site";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const base = new URL(`${protocol}://${host}`);
  const title = "LifeLedger — 暮らしのお金を、ひと目で。";
  const description = "入力した収入・支出を保存し、月次の収支やカテゴリ別内訳を自動集計する家計管理アプリ。";
  return { metadataBase: base, title, description, openGraph: { title, description, type: "website", images: [{ url: "/og.png", width: 1200, height: 630, alt: "LifeLedger 家計管理ダッシュボード" }] }, twitter: { card: "summary_large_image", title, description, images: ["/og.png"] } };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
