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
  accountId: text("account_id"),
  recurringId: text("recurring_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("idx_transactions_user_date").on(table.userId, table.occurredOn),
  index("idx_transactions_user_account_date").on(table.userId, table.accountId, table.occurredOn),
  uniqueIndex("idx_transactions_recurring_occurrence").on(table.userId, table.recurringId, table.occurredOn),
]);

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

export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["income", "expense"] }).notNull(),
  color: text("color").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("idx_categories_user_kind_name").on(table.userId, table.kind, table.name),
  index("idx_categories_user_created").on(table.userId, table.createdAt),
]);

export const hiddenCategories = sqliteTable("hidden_categories", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["income", "expense"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("idx_hidden_categories_user_kind_name").on(table.userId, table.kind, table.name),
]);

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id").primaryKey(),
  displayName: text("display_name").notNull().default(""),
  lifeStage: text("life_stage", { enum: ["general", "student", "working", "family"] }).notNull().default("general"),
  theme: text("theme", { enum: ["system", "light", "dark"] }).notNull().default("system"),
  accent: text("accent", { enum: ["forest", "coral", "amber", "blue"] }).notNull().default("forest"),
  compactMode: integer("compact_mode", { mode: "boolean" }).notNull().default(false),
  hideAmounts: integer("hide_amounts", { mode: "boolean" }).notNull().default(false),
  monthStartDay: integer("month_start_day").notNull().default(1),
  defaultKind: text("default_kind", { enum: ["expense", "income"] }).notNull().default("expense"),
  defaultTab: text("default_tab", { enum: ["overview", "transactions", "subscriptions", "budget", "reports"] }).notNull().default("overview"),
  budgetAlerts: integer("budget_alerts", { mode: "boolean" }).notNull().default(true),
  budgetAlertPercent: integer("budget_alert_percent").notNull().default(80),
  billReminders: integer("bill_reminders", { mode: "boolean" }).notNull().default(true),
  weeklySummary: integer("weekly_summary", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  type: text("type", { enum: ["cash", "bank", "credit_card", "e_money"] }).notNull(),
  openingBalanceMinor: integer("opening_balance_minor").notNull().default(0),
  closingDay: integer("closing_day"),
  billingDay: integer("billing_day"),
  paymentAccountId: text("payment_account_id"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("idx_accounts_user_active").on(table.userId, table.isActive),
]);

export const recurringTransactions = sqliteTable("recurring_transactions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  note: text("note").notNull().default(""),
  category: text("category").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  kind: text("kind", { enum: ["income", "expense"] }).notNull(),
  accountId: text("account_id"),
  frequency: text("frequency", { enum: ["weekly", "monthly"] }).notNull(),
  dayOfMonth: integer("day_of_month"),
  weekday: integer("weekday"),
  nextRunOn: text("next_run_on").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("idx_recurring_user_due").on(table.userId, table.isActive, table.nextRunOn),
]);

export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  lastSuccessAt: integer("last_success_at", { mode: "timestamp_ms" }),
}, (table) => [
  uniqueIndex("idx_push_subscriptions_endpoint").on(table.endpoint),
  index("idx_push_subscriptions_user").on(table.userId),
]);

export const notificationEvents = sqliteTable("notification_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  type: text("type", { enum: ["bill_reminder", "weekly_summary"] }).notNull(),
  eventKey: text("event_key").notNull(),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("idx_notification_events_user_type_key").on(table.userId, table.type, table.eventKey),
]);
