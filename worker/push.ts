import webPush, { type PushSubscription } from "web-push";

export type NotificationEnvironment = Pick<Env, "DB" | "VAPID_PUBLIC_KEY" | "VAPID_SUBJECT"> & {
  VAPID_PRIVATE_KEY: string;
};

type UserNotificationSettings = { user_id: string; bill_reminders: number; weekly_summary: number };
type StoredPushSubscription = { id: string; endpoint: string; p256dh: string; auth: string };
type Bill = { name: string; amount_minor: number; billing_day: number };
type WeeklyTotals = { income: number | null; expense: number | null };
type NotificationPayload = { title: string; body: string; url: string; tag: string };

export function dateInTokyo(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function effectiveBillingDay(year: number, monthIndex: number, billingDay: number) {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return Math.min(lastDay, billingDay);
}

async function deliver(env: NotificationEnvironment, userId: string, payload: NotificationPayload) {
  const rows = await env.DB.prepare("SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?").bind(userId).all<StoredPushSubscription>();
  let delivered = 0;
  for (const row of rows.results) {
    const subscription: PushSubscription = { endpoint: row.endpoint, expirationTime: null, keys: { p256dh: row.p256dh, auth: row.auth } };
    try {
      const request = webPush.generateRequestDetails(subscription, JSON.stringify(payload), {
        TTL: 86_400,
        urgency: "normal",
        topic: payload.tag.slice(0, 32),
        vapidDetails: { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
      });
      const response = await fetch(row.endpoint, { method: request.method, headers: request.headers, body: request.body });
      if (response.ok) {
        delivered += 1;
        await env.DB.prepare("UPDATE push_subscriptions SET last_success_at = ?, updated_at = ? WHERE id = ?").bind(Date.now(), Date.now(), row.id).run();
      } else if (response.status === 404 || response.status === 410) {
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(row.id).run();
      } else {
        console.error(JSON.stringify({ message: "web push rejected", status: response.status, subscriptionId: row.id }));
      }
    } catch (error) {
      console.error(JSON.stringify({ message: "web push failed", subscriptionId: row.id, error: error instanceof Error ? error.message : String(error) }));
    }
  }
  return delivered;
}

async function sendOnce(env: NotificationEnvironment, userId: string, type: "bill_reminder" | "weekly_summary", eventKey: string, payload: NotificationPayload, timestamp: number) {
  const eventId = crypto.randomUUID();
  const claim = await env.DB.prepare(
    "INSERT OR IGNORE INTO notification_events (id, user_id, type, event_key, sent_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(eventId, userId, type, eventKey, timestamp).run();
  if (!claim.meta.changes) return 0;
  const delivered = await deliver(env, userId, payload);
  if (!delivered) await env.DB.prepare("DELETE FROM notification_events WHERE id = ?").bind(eventId).run();
  return delivered;
}

export async function sendScheduledNotifications(env: NotificationEnvironment, scheduledTime: number) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) throw new Error("VAPID settings are missing");
  const today = dateInTokyo(scheduledTime);
  const users = await env.DB.prepare(
    `SELECT DISTINCT ps.user_id,
            COALESCE(us.bill_reminders, 1) AS bill_reminders,
            COALESCE(us.weekly_summary, 0) AS weekly_summary
       FROM push_subscriptions ps
       LEFT JOIN user_settings us ON us.user_id = ps.user_id`,
  ).all<UserNotificationSettings>();
  let delivered = 0;

  for (const user of users.results) {
    if (user.bill_reminders) {
      const target = addDays(today, 3);
      const targetDate = new Date(`${target}T00:00:00Z`);
      const bills = await env.DB.prepare(
        "SELECT name, amount_minor, billing_day FROM subscriptions WHERE user_id = ? AND is_active = 1",
      ).bind(user.user_id).all<Bill>();
      const due = bills.results.filter((bill) => effectiveBillingDay(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), bill.billing_day) === targetDate.getUTCDate());
      if (due.length) {
        const total = due.reduce((sum, bill) => sum + bill.amount_minor, 0);
        const names = due.slice(0, 2).map((bill) => bill.name).join("、") + (due.length > 2 ? `ほか${due.length - 2}件` : "");
        delivered += await sendOnce(env, user.user_id, "bill_reminder", target, {
          title: "3日後に支払い予定があります",
          body: `${names}・合計${new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(total)}`,
          url: "/?tab=subscriptions",
          tag: `bill-${target}`,
        }, scheduledTime);
      }
    }

    const dayOfWeek = new Date(`${today}T00:00:00Z`).getUTCDay();
    if (user.weekly_summary && dayOfWeek === 0) {
      const from = addDays(today, -7);
      const to = addDays(today, -1);
      const totals = await env.DB.prepare(
        `SELECT SUM(CASE WHEN kind = 'income' THEN amount_minor ELSE 0 END) AS income,
                SUM(CASE WHEN kind = 'expense' THEN amount_minor ELSE 0 END) AS expense
           FROM transactions WHERE user_id = ? AND occurred_on BETWEEN ? AND ?`,
      ).bind(user.user_id, from, to).first<WeeklyTotals>();
      const income = totals?.income ?? 0;
      const expense = totals?.expense ?? 0;
      delivered += await sendOnce(env, user.user_id, "weekly_summary", today, {
        title: "1週間の家計サマリー",
        body: `収入 ${new Intl.NumberFormat("ja-JP").format(income)}円・支出 ${new Intl.NumberFormat("ja-JP").format(expense)}円・収支 ${new Intl.NumberFormat("ja-JP").format(income - expense)}円`,
        url: "/?tab=overview",
        tag: `weekly-${today}`,
      }, scheduledTime);
    }
  }
  console.log(JSON.stringify({ message: "scheduled notifications processed", users: users.results.length, delivered, date: today }));
}
