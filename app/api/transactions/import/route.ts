import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { accounts, transactions } from "../../../../db/schema";
import { parseCsv } from "../../../../lib/csv";
import { getAccessUser } from "../../../cloudflare-access";

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 2000;

export async function POST(request: Request) {
  const user = await getAccessUser(request);
  if (!user) return Response.json({ error: "ログインが必要です。" }, { status: 401 });

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_CSV_BYTES) return Response.json({ error: "CSVは2MB以下にしてください。" }, { status: 413 });

  try {
    const csv = (await request.text()).replace(/^\uFEFF/, "");
    if (new TextEncoder().encode(csv).byteLength > MAX_CSV_BYTES) return Response.json({ error: "CSVは2MB以下にしてください。" }, { status: 413 });
    const parsed = parseCsv(csv);
    if (parsed.length < 2) return Response.json({ error: "CSVに取引データがありません。" }, { status: 400 });
    if (parsed.length - 1 > MAX_ROWS) return Response.json({ error: `一度に取り込めるのは${MAX_ROWS}件までです。` }, { status: 400 });

    const headers = parsed[0].map((header) => header.trim());
    const column = (names: string[]) => headers.findIndex((header) => names.includes(header));
    const positions = {
      date: column(["日付", "date"]),
      kind: column(["種別", "kind"]),
      title: column(["内容", "title"]),
      amount: column(["金額", "amount"]),
      category: column(["カテゴリ", "category"]),
      account: column(["口座・カード", "口座", "account"]),
      note: column(["メモ", "note"]),
    };
    if ([positions.date, positions.kind, positions.title, positions.amount, positions.category].some((position) => position < 0)) {
      return Response.json({ error: "必要な列（日付・種別・内容・金額・カテゴリ）がありません。" }, { status: 400 });
    }

    const db = getDb();
    const accountRows = await db.select().from(accounts).where(eq(accounts.userId, user.userId));
    const accountIds = new Map(accountRows.map((account) => [account.name.trim().toLowerCase(), account.id]));
    const validRows: typeof transactions.$inferInsert[] = [];
    const errors: string[] = [];

    parsed.slice(1).forEach((row, index) => {
      const occurredOn = row[positions.date]?.trim() ?? "";
      const kindText = row[positions.kind]?.trim().toLowerCase() ?? "";
      const kind = ["収入", "income"].includes(kindText) ? "income" : ["支出", "expense"].includes(kindText) ? "expense" : null;
      const title = row[positions.title]?.trim() ?? "";
      const amountMinor = Math.round(Number((row[positions.amount] ?? "").replace(/[¥￥,\s]/g, "")));
      const category = row[positions.category]?.trim() ?? "";
      const accountName = positions.account >= 0 ? row[positions.account]?.trim().toLowerCase() ?? "" : "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || !kind || !title || !category || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
        errors.push(`${index + 2}行目`);
        return;
      }
      validRows.push({
        id: crypto.randomUUID(),
        userId: user.userId,
        title: title.slice(0, 80),
        note: positions.note >= 0 ? (row[positions.note] ?? "").trim().slice(0, 160) : "",
        category: category.slice(0, 40),
        occurredOn,
        amountMinor,
        kind,
        accountId: accountName ? accountIds.get(accountName) ?? null : null,
        recurringId: null,
        createdAt: new Date(),
      });
    });

    if (errors.length) return Response.json({ error: `${errors.slice(0, 5).join("、")}の内容を確認してください。` }, { status: 400 });
    for (const row of validRows) await db.insert(transactions).values(row);
    return Response.json({ imported: validRows.length }, { status: 201 });
  } catch (error) {
    console.error("CSV import failed", error);
    return Response.json({ error: "CSVを取り込めませんでした。" }, { status: 500 });
  }
}
