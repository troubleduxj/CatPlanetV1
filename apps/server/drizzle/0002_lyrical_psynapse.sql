CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`planet_id` text NOT NULL,
	`user_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`planet_id`) REFERENCES `planets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_comments_planet` ON `comments` (`planet_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `planets` ADD `visibility` text DEFAULT 'private' NOT NULL;
--> backfill: existing planets stay public (design decision #4)
UPDATE planets SET visibility = 'public';
