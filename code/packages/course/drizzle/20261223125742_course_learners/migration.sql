CREATE TABLE `course_learners` (
	`course_id` text NOT NULL,
	`learner_id` text NOT NULL,
	`name` text NOT NULL,
	`skill_id` text,
	`learned_count` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `course_learners_pk` PRIMARY KEY(`course_id`, `learner_id`),
	CONSTRAINT `fk_course_learners_course_id_courses_course_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`course_id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `course_learners_moved` ON `course_learners` (`course_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `course_learners_learner` ON `course_learners` (`learner_id`);