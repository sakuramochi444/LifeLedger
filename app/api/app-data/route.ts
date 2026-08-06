import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { budgets, subscriptions, userSettings } from "../../../db/schema";
import { getAccessUser } from "../../cloudflare-access";

const DEFAULT_SETTINGS = {
  displayName: "",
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
    const [subscriptionRows, budgetRows, settingsRows] = await Promise.all([
      db.select().from(subscriptions).where(eq(subscriptions.userId, auth.userId)).orderBy(asc(subscriptions.billingDay)),
      db.select().from(budgets).where(eq(budgets.userId, auth.userId)).orderBy(asc(budgets.category)),
      db.select().from(userSettings).where(eq(userSettings.userId, auth.userId)).limit(1),
    ]);
    const saved = settingsRows[0];
    return Response.json({
      subscriptions: subscriptionRows,
      budgets: budgetRows,
      settings: saved ? {
        displayName: saved.displayName,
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
        return Response.json({ error: "サブスクの入力内容を確認してください。" }, { status: 400 });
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

    if (resource === "settings") {
      const themes = ["system", "light", "dark"] as const;
      const accents = ["forest", "coral", "amber", "blue"] as const;
      const kinds = ["expense", "income"] as const;
      const tabs = ["overview", "transactions", "subscriptions", "budget"] as const;
      const theme = themes.includes(payload.theme as typeof themes[number]) ? payload.theme as typeof themes[number] : "system";
      const accent = accents.includes(payload.accent as typeof accents[number]) ? payload.accent as typeof accents[number] : "forest";
      const defaultKind = kinds.includes(payload.defaultKind as typeof kinds[number]) ? payload.defaultKind as typeof kinds[number] : "expense";
      const defaultTab = tabs.includes(payload.defaultTab as typeof tabs[number]) ? payload.defaultTab as typeof tabs[number] : "overview";
      const monthStartDay = Math.min(28, Math.max(1, Math.round(Number(payload.monthStartDay) || 1)));
      const budgetAlertPercent = Math.min(100, Math.max(50, Math.round(Number(payload.budgetAlertPercent) || 80)));
      const row = {
        userId: auth.userId,
        displayName: String(payload.displayName ?? "").trim().slice(0, 60),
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

export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;

  try {
    const url = new URL(request.url);
    const resource = url.searchParams.get("resource");
    const id = url.searchParams.get("id");
    if (!id || (resource !== "subscription" && resource !== "budget")) {
      return Response.json({ error: "削除対象が正しくありません。" }, { status: 400 });
    }
    const table = resource === "subscription" ? subscriptions : budgets;
    await getDb().delete(table).where(and(eq(table.id, id), eq(table.userId, auth.userId)));
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
