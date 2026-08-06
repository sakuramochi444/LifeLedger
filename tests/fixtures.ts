import type { Page } from "@playwright/test";

export const settings = {
  displayName: "テストユーザー", lifeStage: "general", theme: "light", accent: "forest", compactMode: false,
  hideAmounts: false, monthStartDay: 1, defaultKind: "expense", defaultTab: "overview",
  budgetAlerts: true, budgetAlertPercent: 80, billReminders: true, weeklySummary: false,
};

export async function mockAppApi(page: Page) {
  await page.route("**/api/push-subscriptions**", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ publicKey: "test-public-key", subscribed: false }) }));
  await page.route("**/api/transactions", async (route) => {
    if (["POST", "PATCH"].includes(route.request().method())) {
      const payload = route.request().postDataJSON();
      return route.fulfill({ status: route.request().method() === "POST" ? 201 : 200, contentType: "application/json", body: JSON.stringify({ transaction: { id: payload.id || "created", note: "", recurringId: null, createdAt: new Date().toISOString(), ...payload } }) });
    }
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ transactions: [{ id: "tx-1", title: "食料品", note: "週末の買い物", category: "食費", amountMinor: 4200, kind: "expense", occurredOn: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-01`, accountId: "bank-1", recurringId: null }] }) });
  });
  await page.route("**/api/app-data**", async (route) => {
    if (route.request().method() === "DELETE") {
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    if (["POST", "PATCH"].includes(route.request().method())) {
      const payload = route.request().postDataJSON();
      const base = { id: payload.id || "created", isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...payload };
      if (payload.resource === "subscription") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ subscription: base }) });
      if (payload.resource === "budget") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ budget: base }) });
      if (payload.resource === "account") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ account: base }) });
      if (payload.resource === "recurring") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ recurringTransaction: base }) });
      if (payload.resource === "category") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ category: { ...base, color: payload.color } }) });
      if (payload.resource === "hidden-category") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ hiddenCategory: base }) });
    }
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({
      subscriptions: [{ id: "sub-1", name: "動画サービス", amountMinor: 7000, billingDay: 12, category: "娯楽", isActive: true }],
      budgets: [{ id: "budget-1", category: "食費", limitMinor: 50000 }], settings,
      accounts: [{ id: "bank-1", name: "生活口座", type: "bank", openingBalanceMinor: 100000, closingDay: null, billingDay: null, paymentAccountId: null, isActive: true }],
      recurringTransactions: [{ id: "rec-1", title: "家賃", note: "", category: "住まい", amountMinor: 65000, kind: "expense", accountId: "bank-1", frequency: "monthly", dayOfMonth: 25, weekday: null, nextRunOn: "2026-09-25", isActive: true }],
      categories: [],
      hiddenCategories: [],
    }) });
  });
  await page.route("**/api/transactions/export", (route) => route.fulfill({ contentType: "text/csv", body: "日付,種別,内容\n2026-01-01,支出,食料品" }));
}
