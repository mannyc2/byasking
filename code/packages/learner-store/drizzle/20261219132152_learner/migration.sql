CREATE TABLE `credentials` (
	`token_id` text PRIMARY KEY,
	`name` text NOT NULL,
	`agent` text NOT NULL,
	`hash` text NOT NULL UNIQUE,
	`prefix` text NOT NULL,
	`last_four` text NOT NULL,
	`scopes` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer,
	`last_used_at` integer,
	`revoked_at` integer
);
--> statement-breakpoint
CREATE TABLE `diagrams` (
	`diagram_id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`skill_id` text NOT NULL,
	`revision` integer NOT NULL,
	`body` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `enrolments` (
	`course_id` text PRIMARY KEY,
	`title` text NOT NULL,
	`version` integer NOT NULL,
	`enrolled_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE TABLE `events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT,
	`event_id` text NOT NULL,
	`part` integer DEFAULT 0 NOT NULL,
	`schema_version` integer NOT NULL,
	`occurred_at` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	`actor` text NOT NULL,
	`type` text NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `idempotency` (
	`key` text PRIMARY KEY,
	`tool` text NOT NULL,
	`args_hash` text NOT NULL,
	`result` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`job_id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`status_message` text,
	`progress` text,
	`ttl_ms` integer,
	`result` text,
	`error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `learner` (
	`id` integer PRIMARY KEY,
	`learner_id` text NOT NULL,
	`time_zone` text DEFAULT 'UTC' NOT NULL,
	`projection_version` integer DEFAULT 0 NOT NULL,
	`nudges_enabled` integer DEFAULT true NOT NULL,
	`event_count` integer DEFAULT 0 NOT NULL,
	`enrolment_count` integer DEFAULT 0 NOT NULL,
	`skill_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "learner_singleton" CHECK("id" = 1)
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`channel` text NOT NULL,
	`dedupe_key` text NOT NULL UNIQUE,
	`payload` text NOT NULL,
	`available_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`dispatched_at` integer
);
--> statement-breakpoint
CREATE TABLE `rate_buckets` (
	`key` text PRIMARY KEY,
	`tat` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`session_id` text PRIMARY KEY,
	`course_id` text NOT NULL,
	`token_id` text NOT NULL,
	`agent` text NOT NULL,
	`started_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`ended_at` integer,
	`focus_next` text,
	`next_step` text
);
--> statement-breakpoint
CREATE TABLE `skill_state` (
	`course_id` text NOT NULL,
	`skill_id` text NOT NULL,
	`name` text NOT NULL,
	`prerequisites` text NOT NULL,
	`level` integer NOT NULL,
	`card` text NOT NULL,
	`due_at` integer,
	`last_evidence_at` integer,
	`misconceptions` text NOT NULL,
	`version` integer NOT NULL,
	`projection_version` integer NOT NULL,
	CONSTRAINT `skill_state_pk` PRIMARY KEY(`course_id`, `skill_id`)
);
--> statement-breakpoint
CREATE TABLE `transcript_turns` (
	`turn_id` text NOT NULL,
	`external_session_id` text NOT NULL,
	`course_id` text,
	`session_id` text,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`source` text NOT NULL,
	`occurred_at` integer NOT NULL,
	CONSTRAINT `transcript_turns_pk` PRIMARY KEY(`external_session_id`, `turn_id`)
);
--> statement-breakpoint
CREATE INDEX `diagrams_course` ON `diagrams` (`course_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `events_event_part` ON `events` (`event_id`,`part`);--> statement-breakpoint
CREATE INDEX `idempotency_created` ON `idempotency` (`created_at`);--> statement-breakpoint
CREATE INDEX `jobs_created` ON `jobs` (`created_at`);--> statement-breakpoint
CREATE INDEX `outbox_pending` ON `outbox` (`dispatched_at`,`available_at`);--> statement-breakpoint
CREATE INDEX `sessions_open` ON `sessions` (`course_id`,`ended_at`,`last_seen_at`);--> statement-breakpoint
CREATE INDEX `skill_state_due` ON `skill_state` (`due_at`);--> statement-breakpoint
CREATE INDEX `transcript_turns_time` ON `transcript_turns` (`external_session_id`,`occurred_at`);