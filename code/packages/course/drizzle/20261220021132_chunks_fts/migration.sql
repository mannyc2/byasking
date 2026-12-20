-- The full-text index over `chunks`. Written by hand: Drizzle has no virtual tables. `text_key` is the hash a chunk's id
-- starts with, so a search reads only the texts it was asked about.
CREATE VIRTUAL TABLE `chunks_fts` USING fts5(`chunk_id` UNINDEXED, `text_key`, `ref`, `text`, `original_text`, tokenize = 'porter unicode61 remove_diacritics 2');
--> statement-breakpoint
CREATE TRIGGER `chunks_fts_insert` AFTER INSERT ON `chunks` BEGIN INSERT INTO `chunks_fts` (`chunk_id`, `text_key`, `ref`, `text`, `original_text`) VALUES (new.`chunk_id`, substr(new.`chunk_id`, 1, 32), new.`ref`, new.`text`, new.`original_text`); END;
--> statement-breakpoint
CREATE TRIGGER `chunks_fts_delete` AFTER DELETE ON `chunks` BEGIN DELETE FROM `chunks_fts` WHERE `chunk_id` = old.`chunk_id`; END;
