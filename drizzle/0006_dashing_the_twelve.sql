CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`color` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_categories_user_kind_name` ON `categories` (`user_id`,`kind`,`name`);--> statement-breakpoint
CREATE INDEX `idx_categories_user_created` ON `categories` (`user_id`,`created_at`);