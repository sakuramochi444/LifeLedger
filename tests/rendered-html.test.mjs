import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

test("口座と定期取引を重複なく保存するD1スキーマを持つ", async () => {
  const [schema, migration] = await Promise.all([
    source("db/schema.ts"),
    source("drizzle/0003_third_photon.sql"),
  ]);

  assert.match(schema, /export const accounts = sqliteTable/);
  assert.match(schema, /export const recurringTransactions = sqliteTable/);
  assert.match(schema, /uniqueIndex\("idx_transactions_recurring_occurrence"\)/);
  assert.match(migration, /CREATE TABLE `accounts`/);
  assert.match(migration, /CREATE TABLE `recurring_transactions`/);
  assert.match(migration, /CREATE UNIQUE INDEX `idx_transactions_recurring_occurrence`/);
});

test("CronとCSV入出力に運用上の安全策がある", async () => {
  const [worker, config, csvImport, csvExport, csvUtility] = await Promise.all([
    source("worker/index.ts"),
    source("wrangler.jsonc"),
    source("app/api/transactions/import/route.ts"),
    source("app/api/transactions/export/route.ts"),
    source("lib/csv.ts"),
  ]);

  assert.match(worker, /async scheduled/);
  assert.match(worker, /INSERT OR IGNORE INTO transactions/);
  assert.match(config, /"crons": \["5 15 \* \* \*"\]/);
  assert.match(csvImport, /MAX_CSV_BYTES = 2 \* 1024 \* 1024/);
  assert.match(csvImport, /MAX_ROWS = 2000/);
  assert.match(csvExport, /charset=utf-8/);
  assert.match(csvUtility, /CSV injection/);
});

test("スマホ入力時の自動ズームを防ぎつつ利用者の拡大操作を許可する", async () => {
  const [layout, css] = await Promise.all([source("app/layout.tsx"), source("app/globals.css")]);
  assert.doesNotMatch(layout, /userScalable:\s*false|maximumScale:\s*1/);
  assert.match(css, /input,select,textarea\{font-size:16px!important\}/);
  assert.match(css, /pinch-zoom/);
});

test("アプリ終了中のWeb Push通知を安全に処理する", async () => {
  const [schema, migration, api, serviceWorker, sender] = await Promise.all([
    source("db/schema.ts"),
    source("drizzle/0004_dashing_revanche.sql"),
    source("app/api/push-subscriptions/route.ts"),
    source("public/sw.js"),
    source("worker/push.ts"),
  ]);
  assert.match(schema, /export const pushSubscriptions = sqliteTable/);
  assert.match(schema, /export const notificationEvents = sqliteTable/);
  assert.match(migration, /CREATE TABLE `push_subscriptions`/);
  assert.match(api, /getAccessUser/);
  assert.match(api, /endpoint\.length > 2048/);
  assert.match(serviceWorker, /addEventListener\("push"/);
  assert.match(serviceWorker, /showNotification/);
  assert.match(serviceWorker, /addEventListener\("notificationclick"/);
  assert.match(sender, /generateRequestDetails/);
  assert.match(sender, /response\.status === 404 \|\| response\.status === 410/);
  assert.match(sender, /INSERT OR IGNORE INTO notification_events/);
});

test("全家計項目をユーザー単位で編集し、定期支出を固定費へ反映する", async () => {
  const [page, appDataApi, transactionApi] = await Promise.all([
    source("app/page.tsx"),
    source("app/api/app-data/route.ts"),
    source("app/api/transactions/route.ts"),
  ]);
  assert.match(appDataApi, /export async function PATCH/);
  assert.match(transactionApi, /export async function PATCH/);
  assert.match(appDataApi, /eq\(subscriptions\.userId, auth\.userId\)/);
  assert.match(transactionApi, /eq\(transactions\.userId, auth\.userId\)/);
  for (const kind of ["transaction", "subscription", "budget", "account", "recurring"]) {
    assert.match(page, new RegExp(`kind: "${kind}"`));
  }
  assert.match(page, /const fixedCostTotal = subscriptionTotal \+ recurringExpenseMonthlyTotal/);
  assert.match(page, /item\.amountMinor \* 52 \/ 12/);
});

test("設定を右上のダイアログへ集約し学生向け設定を永続化する", async () => {
  const [page, schema, migration, api] = await Promise.all([
    source("app/page.tsx"),
    source("db/schema.ts"),
    source("drizzle/0005_supreme_sebastian_shaw.sql"),
    source("app/api/app-data/route.ts"),
  ]);
  assert.doesNotMatch(page, /id: "settings"/);
  assert.match(page, /aria-label="個人設定を開く"/);
  assert.match(page, /role="dialog"[^>]+aria-labelledby="settings-title"/);
  assert.match(page, /学費/);
  assert.match(page, /アルバイト/);
  assert.match(page, /仕送り/);
  assert.match(page, /奨学金/);
  assert.match(schema, /lifeStage: text\("life_stage"/);
  assert.match(migration, /ADD `life_stage` text DEFAULT 'general' NOT NULL/);
  assert.match(api, /lifeStage/);
});

test("カスタムカテゴリをD1へユーザー単位で保存し、スマホナビを5等分する", async () => {
  const [page, schema, migration, api, css] = await Promise.all([
    source("app/page.tsx"),
    source("db/schema.ts"),
    source("drizzle/0006_dashing_the_twelve.sql"),
    source("app/api/app-data/route.ts"),
    source("app/globals.css"),
  ]);
  assert.match(schema, /export const categories = sqliteTable/);
  assert.match(migration, /CREATE TABLE `categories`/);
  assert.match(api, /eq\(categories\.userId, auth\.userId\)/);
  assert.match(page, /resource: "category"/);
  assert.match(page, /label: "定期購入"/);
  assert.match(page, /icon: "⇄", label: "取引"/);
  assert.match(css, /\.mobile-nav>button\{flex:1 1 20%;width:20%/);
});

test("標準カテゴリの非表示と復元をユーザー単位で永続化する", async () => {
  const [page, schema, api] = await Promise.all([
    source("app/page.tsx"),
    source("db/schema.ts"),
    source("app/api/app-data/route.ts"),
  ]);
  assert.match(schema, /export const hiddenCategories = sqliteTable/);
  assert.match(api, /eq\(hiddenCategories\.userId, auth\.userId\)/);
  assert.match(page, /hideStandardCategory/);
  assert.match(page, /restoreStandardCategory/);
  assert.match(page, /削除した標準カテゴリ/);
});
