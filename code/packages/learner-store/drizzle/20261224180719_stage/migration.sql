CREATE TABLE `stage_answers` (
	`seq` integer PRIMARY KEY,
	`answer_id` text NOT NULL UNIQUE,
	`session_id` text NOT NULL,
	`course_id` text NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stage_beats` (
	`beat_id` text PRIMARY KEY,
	`session_id` text NOT NULL,
	`course_id` text NOT NULL,
	`seq` integer NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stage_own_nodes` (
	`seq` integer PRIMARY KEY,
	`node_id` text NOT NULL UNIQUE,
	`course_id` text NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stage_steers` (
	`session_id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stage_answers_session` ON `stage_answers` (`session_id`,`seq`);--> statement-breakpoint
CREATE UNIQUE INDEX `stage_beats_order` ON `stage_beats` (`session_id`,`seq`);--> statement-breakpoint
CREATE INDEX `stage_own_nodes_course` ON `stage_own_nodes` (`course_id`,`seq`);