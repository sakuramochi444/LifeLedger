import { asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { accounts, transactions } from "../../../../db/schema";
import { createCsv } from "../../../../lib/csv";
import { getAccessUser } from "../../../cloudflare-access";

export async function GET(request: Request) {
  const user = await getAccessUser(request);
  if (!user) return Response.json({ error: "ログインが必要です。" }, { status: 401 });

  try {
    const db = getDb();
    const [rows, accountRows] = await Promise.all([
      db.select().from(transactions).where(eq(transactions.userId, user.userId)).orderBy(asc(transactions.occurredOn)),
      db.select().from(accounts).where(eq(accounts.userId, user.userId)),
    ]);
    const accountNames = new Map(accountRows.map((account) => [account.id, account.name]));
    const csv = createCsv([
      ["日付", "種別", "内容", "金額", "カテゴリ", "口座・カード", "メモ"],
      ...rows.map((row) => [
        row.occurredOn,
        row.kind === "income" ? "収入" : "支出",
        row.title,
        row.amountMinor,
        row.category,
        row.accountId ? accountNames.get(row.accountId) ?? "" : "",
        row.note,
      ]),
    ]);
    const date = new Date().toISOString().slice(0, 10);
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="lifeledger-${date}.csv"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("CSV export failed", error);
    return Response.json({ error: "CSVを書き出せませんでした。" }, { status: 500 });
  }
}
