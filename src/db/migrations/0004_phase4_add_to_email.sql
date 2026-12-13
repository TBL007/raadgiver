ALTER TABLE `emailOutbox` DROP INDEX `emailOutbox_booking_type_recipient_sendAfter_unique`;--> statement-breakpoint
ALTER TABLE `emailOutbox` MODIFY COLUMN `status` enum('pending','sending','sent','failed','skipped') NOT NULL DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE `booking` ADD `manageTokenEnc` text;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD `toEmail` varchar(320);--> statement-breakpoint
UPDATE `emailOutbox` SET `toEmail` = `recipient`;--> statement-breakpoint
ALTER TABLE `emailOutbox` MODIFY COLUMN `toEmail` varchar(320) NOT NULL;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD `claimedAt` datetime;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD CONSTRAINT `emailOutbox_booking_type_toEmail_sendAfter_unique` UNIQUE(`bookingId`,`type`,`toEmail`,`sendAfter`);--> statement-breakpoint
CREATE INDEX `emailOutbox_status_claimedAt_index` ON `emailOutbox` (`status`,`claimedAt`);
