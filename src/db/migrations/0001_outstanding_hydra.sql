CREATE TABLE `resource` (
	`id` int AUTO_INCREMENT NOT NULL,
	`topicId` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` text NOT NULL,
	`url` varchar(500) NOT NULL,
	`provider` varchar(120) NOT NULL,
	`type` enum('guide','service','video','tool') NOT NULL DEFAULT 'guide',
	`sortOrder` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `resource_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `resourceTopic` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(80) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `resourceTopic_id` PRIMARY KEY(`id`),
	CONSTRAINT `resourceTopic_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `advisor` ADD `publicEmail` varchar(320);--> statement-breakpoint
ALTER TABLE `advisor` ADD `photoUrl` varchar(500);--> statement-breakpoint
ALTER TABLE `resource` ADD CONSTRAINT `resource_topicId_resourceTopic_id_fk` FOREIGN KEY (`topicId`) REFERENCES `resourceTopic`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `resource_topicId_index` ON `resource` (`topicId`);--> statement-breakpoint
CREATE INDEX `resource_active_index` ON `resource` (`active`);