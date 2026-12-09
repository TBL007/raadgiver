ALTER TABLE `advisor` ADD `description` text;--> statement-breakpoint
ALTER TABLE `booking` ADD `categoryId` int;--> statement-breakpoint
ALTER TABLE `booking` ADD `categoryName` varchar(120);--> statement-breakpoint
ALTER TABLE `booking` ADD `reason` text;--> statement-breakpoint
ALTER TABLE `booking` ADD CONSTRAINT `booking_categoryId_category_id_fk` FOREIGN KEY (`categoryId`) REFERENCES `category`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `booking_categoryId_index` ON `booking` (`categoryId`);