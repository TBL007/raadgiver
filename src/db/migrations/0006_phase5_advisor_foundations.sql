ALTER TABLE `booking` MODIFY COLUMN `status` enum('booked','cancelledByStudent','cancelledByAdvisor','completed','noShow') NOT NULL DEFAULT 'booked';--> statement-breakpoint
ALTER TABLE `advisor` ADD `feedToken` varchar(64);--> statement-breakpoint
ALTER TABLE `availabilityException` ADD `type` enum('blocked','extra','locationOverride') DEFAULT 'blocked' NOT NULL;--> statement-breakpoint
UPDATE `availabilityException` SET `type` = IF(`isAvailable` = 1, 'extra', 'blocked');--> statement-breakpoint
ALTER TABLE `availabilityRule` ADD `active` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `location` ADD `onlineUrl` varchar(500);--> statement-breakpoint
ALTER TABLE `advisor` ADD CONSTRAINT `advisor_feedToken_unique` UNIQUE(`feedToken`);