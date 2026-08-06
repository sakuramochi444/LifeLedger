CREATE TABLE `hidden_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_hidden_categories_user_kind_name` ON `hidden_categories` (`user_id`,`kind`,`name`);