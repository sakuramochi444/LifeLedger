import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LifeLedger — 暮らしのお金を、ひとつの場所に。",
  description: "収入・支出・サブスクリプション・予算を、すっきり見渡せる家計管理アプリ。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
