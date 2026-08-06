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
