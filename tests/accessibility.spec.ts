import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mockAppApi } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await mockAppApi(page);
  await page.goto("/");
  await expect(page.getByText("データを読み込んでいます…")).toBeHidden();
});

for (const tab of ["ホーム", "取引", "年間"] as const) {
  test(`${tab}タブに自動検出可能なWCAG A/AA違反がない`, async ({ page }) => {
    if (tab !== "ホーム") await page.getByRole("tab").filter({ hasText: tab }).first().click();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations, results.violations.map((item) => `${item.id}: ${item.help}`).join("\n")).toEqual([]);
  });
}

test("設定ポップアップに自動検出可能なWCAG A/AA違反がない", async ({ page }) => {
  await page.getByRole("button", { name: "個人設定を開く" }).click();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations, results.violations.map((item) => `${item.id}: ${item.help}`).join("\n")).toEqual([]);
});
