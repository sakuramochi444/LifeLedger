import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { transactions } from "../../../db/schema";

function requestUserId(request: Request) {
  const userId = request.headers.get("oai-authenticated-user-id");
  if (userId) return userId;
  const hostname = new URL(request.url).hostname;
  return hostname === "localhost" || hostname === "127.0.0.1" ? "local-development" : null;
}

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "データ処理中にエラーが発生しました。";
  return Response.json({ error: message }, { status: 500 });
}

export async function GET(request: Request) {
  const userId = requestUserId(request);
  if (!userId) return Response.json({ error: "ログインが必要です。" }, { status: 401 });
  try {
    const rows = await getDb().select().from(transactions).where(eq(transactions.userId, userId)).orderBy(desc(transactions.occurredOn), desc(transactions.createdAt));
    return Response.json({ transactions: rows });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const userId = requestUserId(request);
  if (!userId) return Response.json({ error: "ログインが必要です。" }, { status: 401 });
  try {
    const payload = (await request.json()) as { title?: string; note?: string; category?: string; occurredOn?: string; amountMinor?: number; kind?: string };
    const title = payload.title?.trim() ?? "";
    const note = payload.note?.trim() ?? "";
    const category = payload.category?.trim() ?? "";
    const occurredOn = payload.occurredOn ?? "";
    const amountMinor = Math.round(Number(payload.amountMinor));
    const kind = payload.kind === "income" ? "income" : payload.kind === "expense" ? "expense" : null;
    if (!title || !category || !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !kind) {
      return Response.json({ error: "入力内容を確認してください。" }, { status: 400 });
    }
    const row = { id: crypto.randomUUID(), userId, title, note, category, occurredOn, amountMinor, kind, createdAt: new Date() } as const;
    await getDb().insert(transactions).values(row);
    return Response.json({ transaction: row }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const userId = requestUserId(request);
  if (!userId) return Response.json({ error: "ログインが必要です。" }, { status: 401 });
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "取引IDが必要です。" }, { status: 400 });
    await getDb().delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
