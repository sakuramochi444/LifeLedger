import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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

export const subscriptions = sqliteTable("subscriptions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  billingDay: integer("billing_day").notNull(),
  category: text("category").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("idx_subscriptions_user_billing").on(table.userId, table.isActive, table.billingDay),
]);

export const budgets = sqliteTable("budgets", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  category: text("category").notNull(),
  limitMinor: integer("limit_minor").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("idx_budgets_user_category").on(table.userId, table.category),
]);

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id").primaryKey(),
  displayName: text("display_name").notNull().default(""),
  theme: text("theme", { enum: ["system", "light", "dark"] }).notNull().default("system"),
  accent: text("accent", { enum: ["forest", "coral", "amber", "blue"] }).notNull().default("forest"),
  compactMode: integer("compact_mode", { mode: "boolean" }).notNull().default(false),
  hideAmounts: integer("hide_amounts", { mode: "boolean" }).notNull().default(false),
  monthStartDay: integer("month_start_day").notNull().default(1),
  defaultKind: text("default_kind", { enum: ["expense", "income"] }).notNull().default("expense"),
  defaultTab: text("default_tab", { enum: ["overview", "transactions", "subscriptions", "budget"] }).notNull().default("overview"),
  budgetAlerts: integer("budget_alerts", { mode: "boolean" }).notNull().default(true),
  budgetAlertPercent: integer("budget_alert_percent").notNull().default(80),
  billReminders: integer("bill_reminders", { mode: "boolean" }).notNull().default(true),
  weeklySummary: integer("weekly_summary", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
