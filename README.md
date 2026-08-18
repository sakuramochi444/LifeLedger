# LifeLedger

暮らしのお金を、ひと目で把握できる個人向け家計管理Webアプリです。

収入・支出の記録だけでなく、月次集計、カテゴリ分析、定期購入、予算、個人設定までを一つの画面で管理できます。PCとスマートフォンの両方で日常的に使えることを重視し、PWAとしてインストールできるようにしました。

> デモ環境は個人データを扱うため、Cloudflare Accessで限定公開しています。閲覧には許可されたアカウントが必要です。

![LifeLedgerのダッシュボード](./public/og.png)

## このプロジェクトについて

家計簿は入力項目や情報量が多くなりやすく、スマートフォンでは「目的の機能まで遠い」「数字が一覧しづらい」という課題があります。

LifeLedgerでは、機能をホーム・取引・定期購入・予算・年間の5つのタブへ分け、設定は右上のボタンからポップアップで開く設計にしました。入力したデータはCloudflare D1へ保存し、集計結果をリアルタイムに画面へ反映します。

このプロジェクトは、自分自身の生活をより効率化するために発案・企画し、実装にはAIを主体的に活用して作成しました。

## 主な機能

- 収入・支出の登録、検索、削除
- 月ごとの収支、平均支出、カテゴリ別内訳の自動集計
- 直近6か月の収支推移
- UTF-8 CSVによる取引のインポート・エクスポート
- 現金・銀行口座・クレジットカード・電子マネーの管理
- 毎週・毎月の定期取引とCloudflare Cronによる自動登録
- アプリを閉じていても届くWeb Push通知
  - 定期購入の請求日の3日前
  - 日曜日の週間サマリー（設定時のみ）
- 年間収支、貯蓄率、12か月推移、カテゴリ内訳の年間レポート
- 定期購入と毎月の請求日の管理
- カテゴリ別予算と利用率アラート
- ライト・ダーク・システムテーマ
- 4種類のアクセントカラー
- 金額非表示、コンパクト表示、初期タブなどの個人設定
- 学生・社会人・家族に合わせた利用スタイルと、学費・教材・サークル・アルバイト・仕送り・奨学金カテゴリ
- PC・タブレット・スマートフォン対応
- PWAインストールとオフライン案内
- Cloudflare Accessによる認証

## 設計で工夫した点

### 1. スマートフォンで迷わない操作

長いダッシュボードをスクロールする構成ではなく、主要機能をタブで切り替える構成にしました。各カードや画面の「＋」から、その項目に合った入力フォームを直接開けます。

iPhoneのノッチやホームインジケーターを考慮した安全領域、44px以上のタップ領域、入力フォーカス時の自動ズーム防止にも対応しています。

### 2. 個人データを守る認証設計

Cloudflare Accessが発行するJWTを、Worker側でJWKS・Issuer・Audienceまで検証しています。認証済みユーザーの安定したIDをすべてのレコードへ付与し、D1の検索・更新・削除でも必ずユーザーIDを条件に含めています。

### 3. PWAキャッシュと家計データの分離

Service Workerが保存するのは静的ファイルとオフライン案内だけです。APIレスポンス、認証情報、家計データはキャッシュしないため、端末のキャッシュから個人データが表示されることを防いでいます。

Cloudflare Access配下でもマニフェストを取得できるよう、認証Cookieを含むPWA設定にしています。

### 4. 設定もクラウドへ永続化

表示名、テーマ、アクセントカラー、金額非表示、月の開始日、初期タブ、予算アラートなどをD1へ保存します。単なる端末設定ではなく、利用者の設定として端末をまたいで利用できる構成です。

## システム構成

```mermaid
flowchart LR
    U[Browser / Installed PWA] --> A[Cloudflare Access]
    A --> W[Cloudflare Worker]
    W --> UI[Vinext / React UI]
    W --> API[Route Handlers]
    API --> AUTH[Access JWT Verification]
    API --> D1[(Cloudflare D1)]
    W --> PUSH[Browser Push Service]
    PUSH --> SW[Service Worker / OS Notification]
    W --> ASSETS[Static Assets]
```

## 使用技術

| 分類 | 技術 |
| --- | --- |
| フロントエンド | React 19, Next.js 16 API, TypeScript |
| ビルド | Vinext, Vite |
| スタイリング | CSS, Tailwind CSS |
| API | Next.js Route Handlers |
| データベース | Cloudflare D1, Drizzle ORM |
| 認証 | Cloudflare Zero Trust Access, JOSE |
| インフラ | Cloudflare Workers, Wrangler |
| PWA | Web App Manifest, Service Worker |
| Push通知 | Web Push, VAPID, Push API, Notifications API |
| テスト | Playwright, axe-core |

## データ構成

| テーブル | 用途 |
| --- | --- |
| `transactions` | 収入・支出 |
| `accounts` | 現金・銀行口座・カード・電子マネー |
| `recurring_transactions` | 毎週・毎月の自動登録ルール |
| `push_subscriptions` | ユーザー・端末ごとのPush購読情報 |
| `notification_events` | 通知の重複送信防止履歴 |
| `subscriptions` | 月額サービスと請求日 |
| `budgets` | カテゴリ別予算 |
| `user_settings` | 表示・家計・通知設定 |

すべての業務データは認証ユーザー単位で分離しています。日付検索やユーザー検索で利用する列にはインデックスを設定しています。

## ローカルでの起動

### 必要な環境

- Node.js 22.13以上
- npm

### セットアップ

```bash
npm install
npx wrangler d1 migrations apply lifeledger-db --local --config wrangler.jsonc
npm run dev
```

ローカル環境では開発用ユーザーが自動的に使用されます。アプリは、開発サーバーが表示するURLから確認できます。

### 品質確認

```bash
npm run lint
npm run build
npm run test:e2e
npm run test:a11y
```

PlaywrightではデスクトップとPixel 7相当の表示を検証し、主要操作、レスポンシブ表示、入力欄の自動ズーム対策、axe-coreによるWCAG A/AAチェックを実行します。初回のみ `npx playwright install chromium` が必要です。

## Cloudflareへのデプロイ

1. Cloudflare D1データベースを作成する
2. `wrangler.jsonc`へD1とCloudflare Accessの設定を記入する
3. D1マイグレーションを適用する
4. ビルドしてWorkerをデプロイする

```bash
npx wrangler d1 migrations apply lifeledger-db --remote --config wrangler.jsonc
npm run build
npx wrangler deploy
```

Web PushではVAPID秘密鍵をソースコードへ保存せず、Cloudflare Workers Secretへ登録します。公開鍵と通知元URLは`wrangler.jsonc`の通常変数です。

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
```

## スマートフォンで通知を有効にする

1. LifeLedgerをスマートフォンのホーム画面へ追加する
2. インストールしたLifeLedgerを開く
3. 右上の設定ボタンから「通知とお知らせ」を開く
4. 「この端末で有効化」を押し、OSの通知許可で「許可」を選ぶ
5. 「請求リマインダー」または「週間サマリー」を有効にして設定を保存する

通知許可は端末ごとに必要です。端末やブラウザ設定で通知を拒否した場合は、OS側の設定からLifeLedgerの通知を許可してください。

## ディレクトリ構成

```text
app/
├─ api/
│  ├─ app-data/        # 定期購入・予算・カテゴリ・個人設定API
│  └─ transactions/    # 取引API
├─ cloudflare-access.ts
├─ page.tsx
├─ globals.css
└─ pwa-register.tsx
db/
├─ index.ts
└─ schema.ts
drizzle/               # D1マイグレーション
public/                # PWA・画像・静的ファイル
worker/                # Cloudflare Workerエントリーポイント
```

定期取引のCronは毎日15:05 UTC（日本時間00:05）に実行します。未実行日がある場合は次回実行時に追いつき、同じ定期取引・日付の重複登録はD1の一意インデックスで防止します。
