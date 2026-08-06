import { expect, test } from "@playwright/test";
import { mockAppApi } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await mockAppApi(page);
  await page.goto("/");
  await expect(page.getByText("データを読み込んでいます…")).toBeHidden();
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

test("スマホ幅で横にはみ出さず、入力時の自動ズーム対策を維持する", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "モバイルプロジェクト専用");
  await page.getByRole("tab").filter({ hasText: "取引" }).first().click();
  const widths = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  await page.getByRole("button", { name: "取引を追加", exact: true }).last().click();
  const fontSize = await page.getByLabel("内容").evaluate((input) => Number.parseFloat(getComputedStyle(input).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
});
