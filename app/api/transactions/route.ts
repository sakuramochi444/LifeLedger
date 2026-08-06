import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { accounts, transactions } from "../../../db/schema";
import { getAccessUser } from "../../cloudflare-access";

type AuthenticationResult =
  | { userId: string; response?: never }
  | { userId?: never; response: Response };

async function authenticate(request: Request): Promise<AuthenticationResult> {
  try {
    const user = await getAccessUser(request);
    if (!user) {
      return {
        response: Response.json(
          { error: "ログインが必要です。" },
          { status: 401 },
        ),
      };
    }

    return { userId: user.userId };
  } catch (error) {
    console.error("Cloudflare Access JWT validation failed", error);
    return {
      response: Response.json(
        { error: "認証情報を検証できませんでした。" },
        { status: 403 },
      ),
    };
  }
}

function errorResponse(error: unknown) {
  console.error("Transaction API error", error);
  return Response.json(
    { error: "データ処理中にエラーが発生しました。" },
    { status: 500 },
  );
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;

  try {
    const rows = await getDb()
      .select()
      .from(transactions)
      .where(eq(transactions.userId, auth.userId))
      .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt));

    return Response.json({ transactions: rows });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as {
      title?: string;
      note?: string;
      category?: string;
      occurredOn?: string;
      amountMinor?: number;
      kind?: string;
      accountId?: string | null;
    };
    const title = payload.title?.trim() ?? "";
    const note = payload.note?.trim() ?? "";
    const category = payload.category?.trim() ?? "";
    const occurredOn = payload.occurredOn ?? "";
    const amountMinor = Math.round(Number(payload.amountMinor));
    const kind =
      payload.kind === "income"
        ? "income"
        : payload.kind === "expense"
          ? "expense"
          : null;
    const accountId = payload.accountId?.trim() || null;

    if (
      !title ||
      !category ||
      !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) ||
      !Number.isSafeInteger(amountMinor) ||
      amountMinor <= 0 ||
      !kind
    ) {
      return Response.json(
        { error: "入力内容を確認してください。" },
        { status: 400 },
      );
    }

    if (accountId) {
      const [account] = await getDb()
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, accountId), eq(accounts.userId, auth.userId)))
        .limit(1);
      if (!account) {
        return Response.json(
          { error: "口座・カードが見つかりません。" },
          { status: 400 },
        );
      }
    }

    const row = {
      id: crypto.randomUUID(),
      userId: auth.userId,
      title,
      note,
      category,
      occurredOn,
      amountMinor,
      kind,
      accountId,
      recurringId: null,
      createdAt: new Date(),
    } as const;

    await getDb().insert(transactions).values(row);
    return Response.json({ transaction: row }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;

  try {
    const payload = (await request.json()) as {
      id?: string;
      title?: string;
      note?: string;
      category?: string;
      occurredOn?: string;
      amountMinor?: number;
      kind?: string;
      accountId?: string | null;
    };
    const id = payload.id?.trim() ?? "";
    const title = payload.title?.trim() ?? "";
    const note = payload.note?.trim() ?? "";
    const category = payload.category?.trim() ?? "";
    const occurredOn = payload.occurredOn ?? "";
    const amountMinor = Math.round(Number(payload.amountMinor));
    const kind = payload.kind === "income" ? "income" : payload.kind === "expense" ? "expense" : null;
    const accountId = payload.accountId?.trim() || null;

    if (!id || !title || title.length > 80 || note.length > 160 || !category || !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !kind) {
      return Response.json({ error: "入力内容を確認してください。" }, { status: 400 });
    }

    const db = getDb();
    if (accountId) {
      const [account] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, accountId), eq(accounts.userId, auth.userId))).limit(1);
      if (!account) return Response.json({ error: "口座・カードが見つかりません。" }, { status: 400 });
    }

    await db.update(transactions).set({ title, note, category, occurredOn, amountMinor, kind, accountId }).where(and(eq(transactions.id, id), eq(transactions.userId, auth.userId)));
    const [saved] = await db.select().from(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, auth.userId))).limit(1);
    if (!saved) return Response.json({ error: "取引が見つかりません。" }, { status: 404 });
    return Response.json({ transaction: saved });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;

  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      return Response.json(
        { error: "取引IDが必要です。" },
        { status: 400 },
      );
    }

    await getDb()
      .delete(transactions)
      .where(
        and(
          eq(transactions.id, id),
          eq(transactions.userId, auth.userId),
        ),
      );

    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
