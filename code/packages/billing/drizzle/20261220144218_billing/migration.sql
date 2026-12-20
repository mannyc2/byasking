CREATE TABLE `age_attestations` (
	`learner_id` text PRIMARY KEY,
	`outcome` text NOT NULL,
	`country_code` text NOT NULL,
	`consent_age` integer NOT NULL,
	`decided_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_events` (
	`event_id` text PRIMARY KEY,
	`type` text NOT NULL,
	`learner_id` text,
	`occurred_at` integer NOT NULL,
	`received_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`learner_id` text PRIMARY KEY,
	`customer_id` text NOT NULL,
	`subscription_id` text NOT NULL,
	`status` text NOT NULL,
	`current_period_end` integer,
	`cancel_at_period_end` integer NOT NULL,
	`as_of` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `usage_ledger` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`learner_id` text NOT NULL,
	`month_key` text NOT NULL,
	`source` text NOT NULL,
	`model` text NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`micro_cents` integer NOT NULL,
	`occurred_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `subscriptions_customer` ON `subscriptions` (`customer_id`);--> statement-breakpoint
CREATE INDEX `usage_ledger_month` ON `usage_ledger` (`learner_id`,`month_key`,`source`,`micro_cents`,`input_tokens`,`output_tokens`);