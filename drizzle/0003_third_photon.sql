CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`opening_balance_minor` integer DEFAULT 0 NOT NULL,
	`closing_day` integer,
	`billing_day` integer,
	`payment_account_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_accounts_user_active` ON `accounts` (`user_id`,`is_active`);--> statement-breakpoint
CREATE TABLE `recurring_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`category` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`kind` text NOT NULL,
	`account_id` text,
	`frequency` text NOT NULL,
	`day_of_month` integer,
	`weekday` integer,
	`next_run_on` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_recurring_user_due` ON `recurring_transactions` (`user_id`,`is_active`,`next_run_on`);--> statement-breakpoint
ALTER TABLE `transactions` ADD `account_id` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `recurring_id` text;--> statement-breakpoint
CREATE INDEX `idx_transactions_user_account_date` ON `transactions` (`user_id`,`account_id`,`occurred_on`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_transactions_recurring_occurrence` ON `transactions` (`user_id`,`recurring_id`,`occurred_on`);