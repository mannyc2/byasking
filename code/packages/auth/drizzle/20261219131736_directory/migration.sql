CREATE TABLE `learner_alarms` (
	`learner_id` text PRIMARY KEY,
	`jurisdiction` text NOT NULL,
	`next_at` integer NOT NULL,
	`reason` text NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_learner_alarms_learner_id_learners_learner_id_fk` FOREIGN KEY (`learner_id`) REFERENCES `learners`(`learner_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `learners` (
	`learner_id` text PRIMARY KEY,
	`user_id` text NOT NULL UNIQUE,
	`jurisdiction` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`delete_after` integer
);
--> statement-breakpoint
CREATE TABLE `tombstones` (
	`learner_id` text PRIMARY KEY,
	`jurisdiction` text NOT NULL,
	`deleted_at` integer NOT NULL,
	`purge_after` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `learner_alarms_due` ON `learner_alarms` (`next_at`,`learner_id`,`jurisdiction`);--> statement-breakpoint
CREATE INDEX `learners_delete_after` ON `learners` (`delete_after`) WHERE delete_after IS NOT NULL;