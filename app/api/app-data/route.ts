import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { accounts, budgets, categories, hiddenCategories, recurringTransactions, subscriptions, userSettings } from "../../../db/schema";
import { getAccessUser } from "../../cloudflare-access";

const DEFAULT_SETTINGS = {
  displayName: "",
  lifeStage: "general" as const,
  theme: "system" as const,
  accent: "forest" as const,
  compactMode: false,
  hideAmounts: false,
  monthStartDay: 1,
  defaultKind: "expense" as const,
  defaultTab: "overview" as const,
  budgetAlerts: true,
  budgetAlertPercent: 80,
  billReminders: true,
  weeklySummary: false,
};

async function authenticate(request: Request) {
  try {
    const user = await getAccessUser(request);
    if (!user) return { response: Response.json({ error: "ログインが必要です。" }, { status: 401 }) };
    return { userId: user.userId };
  } catch (error) {
    console.error("Cloudflare Access JWT validation failed", error);
    return { response: Response.json({ error: "認証情報を検証できませんでした。" }, { status: 403 }) };
  }
}

function fail(error: unknown) {
  console.error("App data API error", error);
  return Response.json({ error: "データ処理中にエラーが発生しました。" }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;

  try {
    const db = getDb();
    const [subscriptionRows, budgetRows, settingsRows, accountRows, recurringRows, categoryRows, hiddenCategoryRows] = await Promise.all([
      db.select().from(subscriptions).where(eq(subscriptions.userId, auth.userId)).orderBy(asc(subscriptions.billingDay)),
      db.select().from(budgets).where(eq(budgets.userId, auth.userId)).orderBy(asc(budgets.category)),
      db.select().from(userSettings).where(eq(userSettings.userId, auth.userId)).limit(1),
      db.select().from(accounts).where(eq(accounts.userId, auth.userId)).orderBy(asc(accounts.createdAt)),
      db.select().from(recurringTransactions).where(eq(recurringTransactions.userId, auth.userId)).orderBy(asc(recurringTransactions.nextRunOn)),
      db.select().from(categories).where(eq(categories.userId, auth.userId)).orderBy(asc(categories.createdAt)),
      db.select().from(hiddenCategories).where(eq(hiddenCategories.userId, auth.userId)).orderBy(asc(hiddenCategories.createdAt)),
    ]);
    const saved = settingsRows[0];
    return Response.json({
      subscriptions: subscriptionRows,
      budgets: budgetRows,
      accounts: accountRows,
      recurringTransactions: recurringRows,
      categories: categoryRows,
      hiddenCategories: hiddenCategoryRows,
      settings: saved ? {
        displayName: saved.displayName,
        lifeStage: saved.lifeStage,
        theme: saved.theme,
        accent: saved.accent,
        compactMode: saved.compactMode,
        hideAmounts: saved.hideAmounts,
        monthStartDay: saved.monthStartDay,
        defaultKind: saved.defaultKind,
        defaultTab: saved.defaultTab,
        budgetAlerts: saved.budgetAlerts,
        budgetAlertPercent: saved.budgetAlertPercent,
        billReminders: saved.billReminders,
        weeklySummary: saved.weeklySummary,
      } : DEFAULT_SETTINGS,
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;

  try {
    const payload = await request.json() as Record<string, unknown>;
    const resource = String(payload.resource ?? "");
    const db = getDb();

    if (resource === "subscription") {
      const name = String(payload.name ?? "").trim();
      const category = String(payload.category ?? "その他").trim();
      const amountMinor = Math.round(Number(payload.amountMinor));
      const billingDay = Math.round(Number(payload.billingDay));
      if (!name || name.length > 80 || !category || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || billingDay < 1 || billingDay > 31) {
        return Response.json({ error: "定期購入の入力内容を確認してください。" }, { status: 400 });
      }
      const row = {
        id: crypto.randomUUID(),
        userId: auth.userId,
        name,
        amountMinor,
        billingDay,
        category,
        isActive: true,
        createdAt: new Date(),
      };
      await db.insert(subscriptions).values(row);
      return Response.json({ subscription: row }, { status: 201 });
    }

    if (resource === "category") {
      const name = String(payload.name ?? "").trim();
      const kind = payload.kind === "income" ? "income" : payload.kind === "expense" ? "expense" : null;
      const color = /^#[0-9a-fA-F]{6}$/.test(String(payload.color ?? "")) ? String(payload.color) : "#6f91ae";
      if (!name || name.length > 40 || !kind) {
        return Response.json({ error: "カテゴリ名と種類を確認してください。" }, { status: 400 });
      }
      const [duplicate] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.userId, auth.userId), eq(categories.kind, kind), eq(categories.name, name))).limit(1);
      if (duplicate) return Response.json({ error: "同じ名前のカテゴリがすでにあります。" }, { status: 409 });
      const row = { id: crypto.randomUUID(), userId: auth.userId, name, kind, color, createdAt: new Date() };
      await db.insert(categories).values(row);
      return Response.json({ category: row }, { status: 201 });
    }

    if (resource === "hidden-category") {
      const name = String(payload.name ?? "").trim();
      const kind = payload.kind === "income" ? "income" : payload.kind === "expense" ? "expense" : null;
      if (!name || name.length > 40 || !kind) {
        return Response.json({ error: "カテゴリ名と種類を確認してください。" }, { status: 400 });
      }
      const [existing] = await db.select().from(hiddenCategories).where(and(eq(hiddenCategories.userId, auth.userId), eq(hiddenCategories.kind, kind), eq(hiddenCategories.name, name))).limit(1);
      if (existing) return Response.json({ hiddenCategory: existing });
      const row = { id: crypto.randomUUID(), userId: auth.userId, name, kind, createdAt: new Date() };
      await db.insert(hiddenCategories).values(row);
      return Response.json({ hiddenCategory: row }, { status: 201 });
    }

    if (resource === "budget") {
      const category = String(payload.category ?? "").trim();
      const limitMinor = Math.round(Number(payload.limitMinor));
      if (!category || category.length > 40 || !Number.isSafeInteger(limitMinor) || limitMinor <= 0) {
        return Response.json({ error: "予算の入力内容を確認してください。" }, { status: 400 });
      }
      const now = new Date();
      const row = {
        id: crypto.randomUUID(),
        userId: auth.userId,
        category,
        limitMinor,
        createdAt: now,
        updatedAt: now,
      };
      await db.insert(budgets).values(row).onConflictDoUpdate({
        target: [budgets.userId, budgets.category],
        set: { limitMinor, updatedAt: now },
      });
      const [saved] = await db.select().from(budgets).where(and(eq(budgets.userId, auth.userId), eq(budgets.category, category))).limit(1);
      return Response.json({ budget: saved }, { status: 201 });
    }

    if (resource === "account") {
      const accountTypes = ["cash", "bank", "credit_card", "e_money"] as const;
      const name = String(payload.name ?? "").trim();
      const type = accountTypes.includes(payload.type as typeof accountTypes[number])
        ? payload.type as typeof accountTypes[number]
        : null;
      const openingBalanceMinor = Math.round(Number(payload.openingBalanceMinor) || 0);
      const closingDay = payload.closingDay ? Math.round(Number(payload.closingDay)) : null;
      const billingDay = payload.billingDay ? Math.round(Number(payload.billingDay)) : null;
      const paymentAccountId = String(payload.paymentAccountId ?? "").trim() || null;
      if (!name || name.length > 80 || !type || !Number.isSafeInteger(openingBalanceMinor) || (closingDay !== null && (closingDay < 1 || closingDay > 31)) || (billingDay !== null && (billingDay < 1 || billingDay > 31))) {
        return Response.json({ error: "口座・カードの入力内容を確認してください。" }, { status: 400 });
      }
      if (paymentAccountId) {
        const [paymentAccount] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, paymentAccountId), eq(accounts.userId, auth.userId))).limit(1);
        if (!paymentAccount) return Response.json({ error: "引落口座が見つかりません。" }, { status: 400 });
      }
      const row = {
        id: crypto.randomUUID(),
        userId: auth.userId,
        name,
        type,
        openingBalanceMinor,
        closingDay: type === "credit_card" ? closingDay : null,
        billingDay: type === "credit_card" ? billingDay : null,
        paymentAccountId: type === "credit_card" ? paymentAccountId : null,
        isActive: true,
        createdAt: new Date(),
      };
      await db.insert(accounts).values(row);
      return Response.json({ account: row }, { status: 201 });
    }

    if (resource === "recurring") {
      const title = String(payload.title ?? "").trim();
      const note = String(payload.note ?? "").trim();
      const category = String(payload.category ?? "").trim();
      const amountMinor = Math.round(Number(payload.amountMinor));
      const kind = payload.kind === "income" ? "income" : payload.kind === "expense" ? "expense" : null;
      const frequency = payload.frequency === "weekly" ? "weekly" : payload.frequency === "monthly" ? "monthly" : null;
      const nextRunOn = String(payload.nextRunOn ?? "");
      const accountId = String(payload.accountId ?? "").trim() || null;
      const dayOfMonth = frequency === "monthly" ? Math.min(28, Math.max(1, Math.round(Number(payload.dayOfMonth) || Number(nextRunOn.slice(8, 10))))) : null;
      const weekday = frequency === "weekly" ? new Date(`${nextRunOn}T00:00:00Z`).getUTCDay() : null;
      if (!title || title.length > 80 || !category || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !kind || !frequency || !/^\d{4}-\d{2}-\d{2}$/.test(nextRunOn)) {
        return Response.json({ error: "定期取引の入力内容を確認してください。" }, { status: 400 });
      }
      if (accountId) {
        const [account] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, accountId), eq(accounts.userId, auth.userId))).limit(1);
        if (!account) return Response.json({ error: "口座・カードが見つかりません。" }, { status: 400 });
      }
      const now = new Date();
      const row = {
        id: crypto.randomUUID(),
        userId: auth.userId,
        title,
        note,
        category,
        amountMinor,
        kind,
        accountId,
        frequency,
        dayOfMonth,
        weekday,
        nextRunOn,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      await db.insert(recurringTransactions).values(row);
      return Response.json({ recurringTransaction: row }, { status: 201 });
    }

    if (resource === "settings") {
      const themes = ["system", "light", "dark"] as const;
      const accents = ["forest", "coral", "amber", "blue"] as const;
      const lifeStages = ["general", "student", "working", "family"] as const;
      const kinds = ["expense", "income"] as const;
      const tabs = ["overview", "transactions", "subscriptions", "budget", "reports"] as const;
      const theme = themes.includes(payload.theme as typeof themes[number]) ? payload.theme as typeof themes[number] : "system";
      const accent = accents.includes(payload.accent as typeof accents[number]) ? payload.accent as typeof accents[number] : "forest";
      const lifeStage = lifeStages.includes(payload.lifeStage as typeof lifeStages[number]) ? payload.lifeStage as typeof lifeStages[number] : "general";
      const defaultKind = kinds.includes(payload.defaultKind as typeof kinds[number]) ? payload.defaultKind as typeof kinds[number] : "expense";
      const defaultTab = tabs.includes(payload.defaultTab as typeof tabs[number]) ? payload.defaultTab as typeof tabs[number] : "overview";
      const monthStartDay = Math.min(28, Math.max(1, Math.round(Number(payload.monthStartDay) || 1)));
      const budgetAlertPercent = Math.min(100, Math.max(50, Math.round(Number(payload.budgetAlertPercent) || 80)));
      const row = {
        userId: auth.userId,
        displayName: String(payload.displayName ?? "").trim().slice(0, 60),
        lifeStage,
        theme,
        accent,
        compactMode: Boolean(payload.compactMode),
        hideAmounts: Boolean(payload.hideAmounts),
        monthStartDay,
        defaultKind,
        defaultTab,
        budgetAlerts: Boolean(payload.budgetAlerts),
        budgetAlertPercent,
        billReminders: Boolean(payload.billReminders),
        weeklySummary: Boolean(payload.weeklySummary),
        updatedAt: new Date(),
      };
      await db.insert(userSettings).values(row).onConflictDoUpdate({
        target: userSettings.userId,
        set: { ...row },
      });
      return Response.json({ settings: row });
    }

    return Response.json({ error: "保存対象が正しくありません。" }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;

  try {
    const payload = await request.json() as Record<string, unknown>;
    const resource = String(payload.resource ?? "");
    const id = String(payload.id ?? "").trim();
    if (!id || !["subscription", "budget", "account", "recurring"].includes(resource)) {
      return Response.json({ error: "編集対象が正しくありません。" }, { status: 400 });
    }
    const db = getDb();

    if (resource === "subscription") {
      const name = String(payload.name ?? "").trim();
      const category = String(payload.category ?? "その他").trim();
      const amountMinor = Math.round(Number(payload.amountMinor));
      const billingDay = Math.round(Number(payload.billingDay));
      if (!name || name.length > 80 || !category || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || billingDay < 1 || billingDay > 31) {
        return Response.json({ error: "定期購入の入力内容を確認してください。" }, { status: 400 });
      }
      await db.update(subscriptions).set({ name, amountMinor, billingDay, category }).where(and(eq(subscriptions.id, id), eq(subscriptions.userId, auth.userId)));
      const [saved] = await db.select().from(subscriptions).where(and(eq(subscriptions.id, id), eq(subscriptions.userId, auth.userId))).limit(1);
      if (!saved) return Response.json({ error: "定期購入が見つかりません。" }, { status: 404 });
      return Response.json({ subscription: saved });
    }

    if (resource === "budget") {
      const category = String(payload.category ?? "").trim();
      const limitMinor = Math.round(Number(payload.limitMinor));
      if (!category || category.length > 40 || !Number.isSafeInteger(limitMinor) || limitMinor <= 0) {
        return Response.json({ error: "予算の入力内容を確認してください。" }, { status: 400 });
      }
      const duplicate = await db.select({ id: budgets.id }).from(budgets).where(and(eq(budgets.userId, auth.userId), eq(budgets.category, category))).limit(1);
      if (duplicate[0] && duplicate[0].id !== id) return Response.json({ error: "同じカテゴリの予算がすでにあります。" }, { status: 409 });
      const now = new Date();
      await db.update(budgets).set({ category, limitMinor, updatedAt: now }).where(and(eq(budgets.id, id), eq(budgets.userId, auth.userId)));
      const [saved] = await db.select().from(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, auth.userId))).limit(1);
      if (!saved) return Response.json({ error: "予算が見つかりません。" }, { status: 404 });
      return Response.json({ budget: saved });
    }

    if (resource === "account") {
      const accountTypes = ["cash", "bank", "credit_card", "e_money"] as const;
      const name = String(payload.name ?? "").trim();
      const type = accountTypes.includes(payload.type as typeof accountTypes[number]) ? payload.type as typeof accountTypes[number] : null;
      const openingBalanceMinor = Math.round(Number(payload.openingBalanceMinor) || 0);
      const closingDay = payload.closingDay ? Math.round(Number(payload.closingDay)) : null;
      const billingDay = payload.billingDay ? Math.round(Number(payload.billingDay)) : null;
      const paymentAccountId = String(payload.paymentAccountId ?? "").trim() || null;
      if (!name || name.length > 80 || !type || !Number.isSafeInteger(openingBalanceMinor) || (closingDay !== null && (closingDay < 1 || closingDay > 31)) || (billingDay !== null && (billingDay < 1 || billingDay > 31))) {
        return Response.json({ error: "口座・カードの入力内容を確認してください。" }, { status: 400 });
      }
      if (paymentAccountId) {
        const [paymentAccount] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, paymentAccountId), eq(accounts.userId, auth.userId))).limit(1);
        if (!paymentAccount || paymentAccountId === id) return Response.json({ error: "引落口座が正しくありません。" }, { status: 400 });
      }
      await db.update(accounts).set({ name, type, openingBalanceMinor, closingDay: type === "credit_card" ? closingDay : null, billingDay: type === "credit_card" ? billingDay : null, paymentAccountId: type === "credit_card" ? paymentAccountId : null }).where(and(eq(accounts.id, id), eq(accounts.userId, auth.userId)));
      const [saved] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, auth.userId))).limit(1);
      if (!saved) return Response.json({ error: "口座・カードが見つかりません。" }, { status: 404 });
      return Response.json({ account: saved });
    }

    const title = String(payload.title ?? "").trim();
    const note = String(payload.note ?? "").trim();
    const category = String(payload.category ?? "").trim();
    const amountMinor = Math.round(Number(payload.amountMinor));
    const kind = payload.kind === "income" ? "income" : payload.kind === "expense" ? "expense" : null;
    const frequency = payload.frequency === "weekly" ? "weekly" : payload.frequency === "monthly" ? "monthly" : null;
    const nextRunOn = String(payload.nextRunOn ?? "");
    const accountId = String(payload.accountId ?? "").trim() || null;
    const dayOfMonth = frequency === "monthly" ? Math.min(28, Math.max(1, Math.round(Number(nextRunOn.slice(8, 10))))) : null;
    const weekday = frequency === "weekly" ? new Date(`${nextRunOn}T00:00:00Z`).getUTCDay() : null;
    if (!title || title.length > 80 || note.length > 160 || !category || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !kind || !frequency || !/^\d{4}-\d{2}-\d{2}$/.test(nextRunOn)) {
      return Response.json({ error: "定期取引の入力内容を確認してください。" }, { status: 400 });
    }
    if (accountId) {
      const [account] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, accountId), eq(accounts.userId, auth.userId))).limit(1);
      if (!account) return Response.json({ error: "口座・カードが見つかりません。" }, { status: 400 });
    }
    await db.update(recurringTransactions).set({ title, note, category, amountMinor, kind, accountId, frequency, dayOfMonth, weekday, nextRunOn, updatedAt: new Date() }).where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, auth.userId)));
    const [saved] = await db.select().from(recurringTransactions).where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, auth.userId))).limit(1);
    if (!saved) return Response.json({ error: "定期取引が見つかりません。" }, { status: 404 });
    return Response.json({ recurringTransaction: saved });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;

  try {
    const url = new URL(request.url);
    const resource = url.searchParams.get("resource");
    const id = url.searchParams.get("id");
    if (!id || !["subscription", "budget", "account", "recurring", "category", "hidden-category"].includes(resource ?? "")) {
      return Response.json({ error: "削除対象が正しくありません。" }, { status: 400 });
    }
    const db = getDb();
    if (resource === "subscription") await db.delete(subscriptions).where(and(eq(subscriptions.id, id), eq(subscriptions.userId, auth.userId)));
    if (resource === "budget") await db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, auth.userId)));
    if (resource === "account") await db.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, auth.userId)));
    if (resource === "recurring") await db.delete(recurringTransactions).where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, auth.userId)));
    if (resource === "category") await db.delete(categories).where(and(eq(categories.id, id), eq(categories.userId, auth.userId)));
    if (resource === "hidden-category") await db.delete(hiddenCategories).where(and(eq(hiddenCategories.id, id), eq(hiddenCategories.userId, auth.userId)));
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
