import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const transactions = sqliteTable("transactions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  note: text("note").notNull().default(""),
  category: text("category").notNull(),
  occurredOn: text("occurred_on").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  kind: text("kind", { enum: ["income", "expense"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("idx_transactions_user_date").on(table.userId, table.occurredOn)]);

export type Transaction = typeof transactions.$inferSelect;
