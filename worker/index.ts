/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";
import { dateInTokyo, sendScheduledNotifications, type NotificationEnvironment } from "./push";

type WorkerEnvironment = Env & NotificationEnvironment & {
  IMAGES?: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
};

type RecurringRow = {
  id: string;
  user_id: string;
  title: string;
  note: string;
  category: string;
  amount_minor: number;
  kind: "income" | "expense";
  account_id: string | null;
  frequency: "weekly" | "monthly";
  day_of_month: number | null;
  next_run_on: string;
};

function nextOccurrence(row: RecurringRow, current: string) {
  const date = new Date(`${current}T00:00:00Z`);
  if (row.frequency === "weekly") {
    date.setUTCDate(date.getUTCDate() + 7);
  } else {
    date.setUTCMonth(date.getUTCMonth() + 1, Math.min(28, Math.max(1, row.day_of_month ?? date.getUTCDate())));
  }
  return date.toISOString().slice(0, 10);
}

async function registerDueRecurringTransactions(db: D1Database, scheduledTime: number) {
  const today = dateInTokyo(scheduledTime);
  const due = await db.prepare(
    `SELECT id, user_id, title, note, category, amount_minor, kind, account_id,
            frequency, day_of_month, next_run_on
       FROM recurring_transactions
      WHERE is_active = 1 AND next_run_on <= ?
      ORDER BY next_run_on
      LIMIT 200`,
  ).bind(today).all<RecurringRow>();

  let created = 0;
  for (const row of due.results) {
    const statements: D1PreparedStatement[] = [];
    let occurrence = row.next_run_on;
    let iterations = 0;
    while (occurrence <= today && iterations < 104) {
      statements.push(
        db.prepare(
          `INSERT OR IGNORE INTO transactions
            (id, user_id, title, note, category, occurred_on, amount_minor, kind, account_id, recurring_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          crypto.randomUUID(),
          row.user_id,
          row.title,
          row.note,
          row.category,
          occurrence,
          row.amount_minor,
          row.kind,
          row.account_id,
          row.id,
          scheduledTime,
        ),
      );
      occurrence = nextOccurrence(row, occurrence);
      iterations += 1;
      created += 1;
    }
    statements.push(
      db.prepare("UPDATE recurring_transactions SET next_run_on = ?, updated_at = ? WHERE id = ?")
        .bind(occurrence, scheduledTime, row.id),
    );
    await db.batch(statements);
  }
  console.log(JSON.stringify({ message: "recurring transactions processed", due: due.results.length, created, date: today }));
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: WorkerEnvironment, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      if (!env.IMAGES) return new Response("Image transformations are unavailable", { status: 404 });
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },

  async scheduled(controller: ScheduledController, env: WorkerEnvironment): Promise<void> {
    const recurring = registerDueRecurringTransactions(env.DB, controller.scheduledTime);
    const notifications = sendScheduledNotifications(env, controller.scheduledTime);
    const [recurringResult, notificationResult] = await Promise.allSettled([recurring, notifications]);
    if (notificationResult.status === "rejected") console.error(JSON.stringify({ message: "scheduled notifications failed", error: notificationResult.reason instanceof Error ? notificationResult.reason.message : String(notificationResult.reason) }));
    if (recurringResult.status === "rejected") {
      console.error(JSON.stringify({ message: "recurring transaction cron failed", error: recurringResult.reason instanceof Error ? recurringResult.reason.message : String(recurringResult.reason) }));
      throw recurringResult.reason;
    }
  },
};

export default worker satisfies ExportedHandler<WorkerEnvironment>;
