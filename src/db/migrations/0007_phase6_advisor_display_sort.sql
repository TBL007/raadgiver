ALTER TABLE `advisor` ADD `displayName` varchar(255);--> statement-breakpoint
ALTER TABLE `advisor` ADD `sortOrder` int DEFAULT 0 NOT NULL;