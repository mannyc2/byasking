CREATE TABLE `grade_corrections` (
	`correction_id` text PRIMARY KEY,
	`check_id` text NOT NULL,
	`course_id` text NOT NULL,
	`skill_id` text NOT NULL,
	`from_outcome` text NOT NULL,
	`to_outcome` text NOT NULL,
	`grader` text NOT NULL,
	`reason` text,
	`actor` text NOT NULL,
	`corrected_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `learner_secrets` (
	`name` text PRIMARY KEY,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`last_four` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `learner` ADD `nudge_time` text DEFAULT '08:30' NOT NULL;--> statement-breakpoint
ALTER TABLE `learner` ADD `appearance` text;--> statement-breakpoint
CREATE INDEX `grade_corrections_check` ON `grade_corrections` (`check_id`);