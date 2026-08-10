import { expect, test } from "@playwright/test";
import { mockAppApi } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await mockAppApi(page);
  await page.goto("/");
  await expect(page.getByText("データを読み込んでいます…")).toBeHidden();
});

test("ホームに持っているお金の総額を表示する", async ({ page }) => {
  const summary = page.getByRole("region", { name: "資産と今月の概要" });
  await expect(summary).toContainText("総資産");
  await expect(summary).toContainText(/[¥￥]95,800/);
  await expect(summary).toContainText("現金・銀行・電子マネーの現在残高");
});

test("口座を指定して取引を追加し、年間レポートへ移動できる", async ({ page }) => {
  await page.getByRole("tab").filter({ hasText: "取引" }).first().click();
  await expect(page.getByRole("heading", { name: "生活口座" })).toBeVisible();
  await page.getByRole("button", { name: "取引を追加", exact: true }).first().click();
  await page.getByLabel("内容").fill("電気代");
  await page.getByLabel("金額").fill("7300");
  await page.getByLabel("口座・カード").selectOption("bank-1");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("電気代", { exact: true })).toBeVisible();
  await page.getByRole("tab").filter({ hasText: "年間" }).first().click();
  await expect(page.getByRole("heading", { name: /年間レポート/ })).toBeVisible();
  await expect(page.getByText("月別の収支")).toBeVisible();
});

test("定期取引と口座カードの管理欄を表示する", async ({ page }) => {
  await page.getByRole("tab").filter({ hasText: "取引" }).first().click();
  await expect(page.getByRole("heading", { name: "口座・カード" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "家賃" })).toBeVisible();
  await page.getByRole("button", { name: "定期取引を追加", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("毎週または毎月");
});

test("各項目を既存値から編集し、定期支出を固定費へ含める", async ({ page }) => {
  await expect(page.getByText(/[¥￥]72,000/)).toBeVisible();
  await expect(page.getByText("定期購入1件・定期取引1件（月額換算）")).toBeVisible();

  await page.getByRole("tab").filter({ hasText: "取引" }).first().click();
  await page.getByRole("button", { name: "食料品を編集" }).click();
  await expect(page.getByRole("dialog")).toContainText("取引を編集");
  await expect(page.getByLabel("内容")).toHaveValue("食料品");
  await page.getByLabel("内容").fill("食料品（更新）");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("食料品（更新）", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "生活口座を編集" }).click();
  await expect(page.getByLabel("名前")).toHaveValue("生活口座");
  await page.getByRole("button", { name: "閉じる" }).click();
  await page.getByRole("button", { name: "家賃を編集" }).click();
  await expect(page.getByLabel("内容")).toHaveValue("家賃");
  await page.getByRole("button", { name: "閉じる" }).click();

  await page.getByRole("tab").filter({ hasText: "定期購入" }).first().click();
  await page.getByRole("button", { name: "動画サービスを編集" }).click();
  await expect(page.getByLabel("サービス名")).toHaveValue("動画サービス");
  await page.getByRole("button", { name: "閉じる" }).click();

  await page.getByRole("tab").filter({ hasText: "予算" }).first().click();
  await page.getByRole("button", { name: "食費予算を編集" }).click();
  await expect(page.getByLabel("月間上限")).toHaveValue("50000");
});

test("右上の設定ボタンから個人設定をポップアップ表示する", async ({ page }) => {
  await expect(page.getByRole("tab", { name: /設定/ })).toHaveCount(0);
  await page.getByRole("button", { name: "個人設定を開く" }).click();
  await expect(page.getByRole("dialog", { name: "個人設定" })).toBeVisible();
  const control = page.locator(".push-control");
  await expect(control).toContainText("プッシュ通知");
  await expect(control).toContainText(/有効|無効/);
});

test("個人設定でカテゴリを追加・削除できる", async ({ page }) => {
  await page.getByRole("button", { name: "個人設定を開く" }).click();
  await page.getByLabel("新しいカテゴリ名").fill("ペット");
  await page.getByRole("button", { name: "追加", exact: true }).click();
  await expect(page.getByRole("button", { name: "ペットを削除" })).toHaveCount(1);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "ペットを削除" }).click();
  await expect(page.getByText("ペット", { exact: true })).toHaveCount(0);
});

test("標準カテゴリを削除して復元できる", async ({ page }) => {
  await page.getByRole("button", { name: "個人設定を開く" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "食費を削除" }).click();
  await expect(page.getByRole("button", { name: "食費を復元" })).toHaveCount(1);
  await page.getByRole("button", { name: "食費を復元" }).click();
  await expect(page.getByRole("button", { name: "食費を削除" })).toHaveCount(1);
});

test("学生向け利用スタイルと収支カテゴリを選択できる", async ({ page }) => {
  await page.getByRole("button", { name: "個人設定を開く" }).click();
  await page.getByLabel("利用スタイル").selectOption("student");
  await expect(page.getByText("学生向けカテゴリを利用できます")).toBeVisible();
  await expect(page.getByText(/学費・教材・サークル/)).toBeVisible();
  await page.getByRole("button", { name: "設定を閉じる" }).click();
  await page.getByRole("button", { name: "収入を追加" }).click();
  await expect(page.getByLabel("カテゴリ")).toContainText("アルバイト");
  await expect(page.getByLabel("カテゴリ")).toContainText("仕送り");
  await expect(page.getByLabel("カテゴリ")).toContainText("奨学金");
});

test("スマホ幅で横にはみ出さず、入力時の自動ズーム対策を維持する", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "モバイルプロジェクト専用");
  await page.getByRole("tab").filter({ hasText: "取引" }).first().click();
  const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  await page.getByRole("button", { name: "取引を追加", exact: true }).last().click();
  const fontSize = await page.getByLabel("内容").evaluate((input) => Number.parseFloat(getComputedStyle(input).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
  await expect(page.locator(".mobile-nav > button")).toHaveCount(5);
});
