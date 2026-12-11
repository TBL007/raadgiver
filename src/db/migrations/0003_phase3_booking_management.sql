ALTER TABLE `emailOutbox` ADD INDEX `emailOutbox_bookingId_index` (`bookingId`);--> statement-breakpoint
ALTER TABLE `emailOutbox` DROP INDEX `emailOutbox_booking_type_sendAfter_unique`;--> statement-breakpoint
ALTER TABLE `emailOutbox` MODIFY COLUMN `status` enum('pending','sent','failed','skipped') NOT NULL DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE `booking` ADD `replacesBookingId` varchar(36);--> statement-breakpoint
ALTER TABLE `booking` ADD `sequence` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `booking` ADD `cancelReason` text;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD `recipient` varchar(320) NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE `emailOutbox` ALTER COLUMN `recipient` DROP DEFAULT;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD `bodyHtml` text;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD `bodyText` text;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD CONSTRAINT `emailOutbox_booking_type_recipient_sendAfter_unique` UNIQUE(`bookingId`,`type`,`recipient`,`sendAfter`);--> statement-breakpoint
ALTER TABLE `booking` ADD CONSTRAINT `booking_replacesBookingId_booking_id_fk` FOREIGN KEY (`replacesBookingId`) REFERENCES `booking`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `booking_replacesBookingId_index` ON `booking` (`replacesBookingId`);