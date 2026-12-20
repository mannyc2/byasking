ALTER TABLE `enrolments` ADD `skill_order` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `enrolments` ADD `last_next_step` text;--> statement-breakpoint
ALTER TABLE `enrolments` ADD `last_focus_next` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `client` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `skill_state` ADD `last_rated_day` text;--> statement-breakpoint
ALTER TABLE `skill_state` ADD `evidence` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
-- SQLite can't change a column's default in place, so the one-row settings table is copied. Nothing has ever offered
-- learners the nudges switch, so nobody chose the old default of on: every learner starts again with nudges off.
CREATE TABLE `__new_learner` (
	`id` integer PRIMARY KEY,
	`learner_id` text NOT NULL,
	`time_zone` text DEFAULT 'UTC' NOT NULL,
	`projection_version` integer DEFAULT 0 NOT NULL,
	`nudges_enabled` integer DEFAULT false NOT NULL,
	`event_count` integer DEFAULT 0 NOT NULL,
	`enrolment_count` integer DEFAULT 0 NOT NULL,
	`skill_count` integer DEFAULT 0 NOT NULL,
	`turn_count` integer DEFAULT 0 NOT NULL,
	`turn_bytes` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "learner_singleton" CHECK("id" = 1)
);
--> statement-breakpoint
INSERT INTO `__new_learner`(`id`, `learner_id`, `time_zone`, `projection_version`, `nudges_enabled`, `event_count`, `enrolment_count`, `skill_count`, `turn_count`, `turn_bytes`, `created_at`) SELECT `id`, `learner_id`, `time_zone`, `projection_version`, 0, `event_count`, `enrolment_count`, `skill_count`, (SELECT count(*) FROM `transcript_turns`), (SELECT coalesce(sum(length(CAST(`text` AS BLOB))), 0) FROM `transcript_turns`), `created_at` FROM `learner`;--> statement-breakpoint
DROP TABLE `learner`;--> statement-breakpoint
ALTER TABLE `__new_learner` RENAME TO `learner`;
