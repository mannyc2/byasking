CREATE TABLE `chunks` (
	`chunk_id` text PRIMARY KEY,
	`source_id` text NOT NULL,
	`course_id` text NOT NULL,
	`seq` integer NOT NULL,
	`ref` text NOT NULL,
	`text` text NOT NULL,
	`original_text` text,
	`embedding_status` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `course_counts` (
	`course_id` text PRIMARY KEY,
	`enrolled_count` integer DEFAULT 0 NOT NULL,
	`active_week_bucket` integer DEFAULT 0 NOT NULL,
	`active_week_count` integer DEFAULT 0 NOT NULL,
	`finished_count` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `fk_course_counts_course_id_courses_course_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`course_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `course_reports` (
	`report_id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`reason` text NOT NULL,
	`details` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_course_reports_course_id_courses_course_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`course_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `course_versions` (
	`course_id` text NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`skills_json` text NOT NULL,
	`summary` text NOT NULL,
	`published_at` integer,
	CONSTRAINT `course_versions_pk` PRIMARY KEY(`course_id`, `version`),
	CONSTRAINT `fk_course_versions_course_id_courses_course_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`course_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `courses` (
	`course_id` text PRIMARY KEY,
	`owner_learner_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`visibility` text NOT NULL,
	`latest_version` integer NOT NULL,
	`rights_confirmed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shared_beats` (
	`beat_id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`version` integer NOT NULL,
	`skill_id` text NOT NULL,
	`title` text NOT NULL,
	`refs_json` text NOT NULL,
	`payload_json` text NOT NULL,
	`pinned` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_shared_beats_course_id_courses_course_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`course_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `sources` (
	`source_id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`title` text NOT NULL,
	`edition` text NOT NULL,
	`translator` text NOT NULL,
	`licence` text NOT NULL,
	`reference_scheme` text NOT NULL,
	`include_original` integer NOT NULL,
	`status` text NOT NULL,
	`sha256` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_sources_course_id_courses_course_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`course_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `course_reports_course` ON `course_reports` (`course_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `courses_public` ON `courses` (`created_at`,`course_id`) WHERE visibility = 'public';--> statement-breakpoint
CREATE INDEX `courses_owner` ON `courses` (`owner_learner_id`);--> statement-breakpoint
CREATE INDEX `shared_beats_skill` ON `shared_beats` (`course_id`,`skill_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `sources_course_text` ON `sources` (`course_id`,`sha256`);--> statement-breakpoint
CREATE INDEX `sources_text` ON `sources` (`sha256`);