CREATE TABLE `budgets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`category` text NOT NULL,
	`limit_minor` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_budgets_user_category` ON `budgets` (`user_id`,`category`);--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`billing_day` integer NOT NULL,
	`category` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_subscriptions_user_billing` ON `subscriptions` (`user_id`,`is_active`,`billing_day`);--> statement-breakpoint
CREATE TABLE `user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`display_name` text DEFAULT '' NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL,
	`accent` text DEFAULT 'forest' NOT NULL,
	`compact_mode` integer DEFAULT false NOT NULL,
	`hide_amounts` integer DEFAULT false NOT NULL,
	`month_start_day` integer DEFAULT 1 NOT NULL,
	`default_kind` text DEFAULT 'expense' NOT NULL,
	`default_tab` text DEFAULT 'overview' NOT NULL,
	`budget_alerts` integer DEFAULT true NOT NULL,
	`budget_alert_percent` integer DEFAULT 80 NOT NULL,
	`bill_reminders` integer DEFAULT true NOT NULL,
	`weekly_summary` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL
);
