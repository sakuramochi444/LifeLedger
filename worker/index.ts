/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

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
  const today = new Date(scheduledTime).toISOString().slice(0, 10);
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
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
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

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    try {
      await registerDueRecurringTransactions(env.DB, controller.scheduledTime);
    } catch (error) {
      console.error(JSON.stringify({
        message: "recurring transaction cron failed",
        error: error instanceof Error ? error.message : String(error),
      }));
      throw error;
    }
  },
};

export default worker;
