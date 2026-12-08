CREATE TABLE `account` (
	`id` varchar(64) NOT NULL,
	`userId` varchar(64) NOT NULL,
	`providerId` varchar(64) NOT NULL,
	`accountId` varchar(255) NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` datetime,
	`refreshTokenExpiresAt` datetime,
	`scope` text,
	`password` text,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `account_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `advisor` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` varchar(64) NOT NULL,
	`title` varchar(120) NOT NULL DEFAULT 'Rådgiver',
	`phone` varchar(32),
	`active` boolean NOT NULL DEFAULT true,
	`disabledAt` datetime,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `advisor_id` PRIMARY KEY(`id`),
	CONSTRAINT `advisor_userId_unique` UNIQUE(`userId`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `advisorCategory` (
	`advisorId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `advisorCategory_advisorId_categoryId_pk` PRIMARY KEY(`advisorId`,`categoryId`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `auditLog` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`actorUserId` varchar(64),
	`action` varchar(80) NOT NULL,
	`entityType` varchar(64) NOT NULL,
	`entityId` varchar(64) NOT NULL,
	`metadata` json,
	`createdAt` datetime NOT NULL,
	CONSTRAINT `auditLog_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `availabilityException` (
	`id` int AUTO_INCREMENT NOT NULL,
	`advisorId` int NOT NULL,
	`date` date NOT NULL,
	`startMinute` smallint,
	`endMinute` smallint,
	`locationId` int,
	`isAvailable` boolean NOT NULL DEFAULT true,
	`note` varchar(255),
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `availabilityException_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `availabilityRule` (
	`id` int AUTO_INCREMENT NOT NULL,
	`advisorId` int NOT NULL,
	`weekday` tinyint NOT NULL,
	`startMinute` smallint NOT NULL,
	`endMinute` smallint NOT NULL,
	`locationId` int NOT NULL,
	`validFrom` date,
	`validTo` date,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `availabilityRule_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `booking` (
	`id` varchar(36) NOT NULL,
	`advisorId` int NOT NULL,
	`studentName` varchar(120) NOT NULL,
	`studentEmail` varchar(320) NOT NULL,
	`studentPhone` varchar(32),
	`startAt` datetime NOT NULL,
	`endAt` datetime NOT NULL,
	`durationMinutes` smallint NOT NULL,
	`status` enum('booked','cancelledByStudent','cancelledByAdvisor') NOT NULL DEFAULT 'booked',
	`locationId` int NOT NULL,
	`locationName` varchar(120) NOT NULL,
	`locationAddress` varchar(255) NOT NULL,
	`manageTokenHash` char(64) NOT NULL,
	`reminderSentAt` datetime,
	`cancelledAt` datetime,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `booking_id` PRIMARY KEY(`id`),
	CONSTRAINT `booking_manageTokenHash_unique` UNIQUE(`manageTokenHash`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `bookingSlot` (
	`advisorId` int NOT NULL,
	`slotStart` datetime NOT NULL,
	`bookingId` varchar(36) NOT NULL,
	CONSTRAINT `bookingSlot_advisorId_slotStart_pk` PRIMARY KEY(`advisorId`,`slotStart`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `category` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `category_id` PRIMARY KEY(`id`),
	CONSTRAINT `category_name_unique` UNIQUE(`name`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `emailOutbox` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookingId` varchar(36) NOT NULL,
	`type` enum('confirmation','reminder','locationChanged','cancelled','changed') NOT NULL,
	`status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`sendAfter` datetime NOT NULL,
	`sentAt` datetime,
	`lastError` text,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `emailOutbox_id` PRIMARY KEY(`id`),
	CONSTRAINT `emailOutbox_booking_type_sendAfter_unique` UNIQUE(`bookingId`,`type`,`sendAfter`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `location` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`address` varchar(255) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `location_id` PRIMARY KEY(`id`),
	CONSTRAINT `location_name_unique` UNIQUE(`name`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `session` (
	`id` varchar(64) NOT NULL,
	`userId` varchar(64) NOT NULL,
	`token` varchar(255) NOT NULL,
	`expiresAt` datetime NOT NULL,
	`ipAddress` varchar(64),
	`userAgent` text,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `session_id` PRIMARY KEY(`id`),
	CONSTRAINT `session_token_unique` UNIQUE(`token`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `siteContent` (
	`id` int AUTO_INCREMENT NOT NULL,
	`contentKey` varchar(120) NOT NULL,
	`value` text NOT NULL,
	`updatedByUserId` varchar(64),
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `siteContent_id` PRIMARY KEY(`id`),
	CONSTRAINT `siteContent_contentKey_unique` UNIQUE(`contentKey`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `user` (
	`id` varchar(64) NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(320) NOT NULL,
	`emailVerified` boolean NOT NULL DEFAULT false,
	`image` text,
	`role` enum('advisor','admin') NOT NULL DEFAULT 'advisor',
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `user_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_email_unique` UNIQUE(`email`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` varchar(64) NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` text NOT NULL,
	`expiresAt` datetime NOT NULL,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `verification_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `account` ADD CONSTRAINT `account_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisor` ADD CONSTRAINT `advisor_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisorCategory` ADD CONSTRAINT `advisorCategory_advisorId_advisor_id_fk` FOREIGN KEY (`advisorId`) REFERENCES `advisor`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advisorCategory` ADD CONSTRAINT `advisorCategory_categoryId_category_id_fk` FOREIGN KEY (`categoryId`) REFERENCES `category`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `auditLog` ADD CONSTRAINT `auditLog_actorUserId_user_id_fk` FOREIGN KEY (`actorUserId`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `availabilityException` ADD CONSTRAINT `availabilityException_advisorId_advisor_id_fk` FOREIGN KEY (`advisorId`) REFERENCES `advisor`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `availabilityException` ADD CONSTRAINT `availabilityException_locationId_location_id_fk` FOREIGN KEY (`locationId`) REFERENCES `location`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `availabilityRule` ADD CONSTRAINT `availabilityRule_advisorId_advisor_id_fk` FOREIGN KEY (`advisorId`) REFERENCES `advisor`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `availabilityRule` ADD CONSTRAINT `availabilityRule_locationId_location_id_fk` FOREIGN KEY (`locationId`) REFERENCES `location`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking` ADD CONSTRAINT `booking_advisorId_advisor_id_fk` FOREIGN KEY (`advisorId`) REFERENCES `advisor`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `booking` ADD CONSTRAINT `booking_locationId_location_id_fk` FOREIGN KEY (`locationId`) REFERENCES `location`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookingSlot` ADD CONSTRAINT `bookingSlot_advisorId_advisor_id_fk` FOREIGN KEY (`advisorId`) REFERENCES `advisor`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookingSlot` ADD CONSTRAINT `bookingSlot_bookingId_booking_id_fk` FOREIGN KEY (`bookingId`) REFERENCES `booking`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `emailOutbox` ADD CONSTRAINT `emailOutbox_bookingId_booking_id_fk` FOREIGN KEY (`bookingId`) REFERENCES `booking`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `siteContent` ADD CONSTRAINT `siteContent_updatedByUserId_user_id_fk` FOREIGN KEY (`updatedByUserId`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `account_userId_index` ON `account` (`userId`);--> statement-breakpoint
CREATE INDEX `advisor_active_index` ON `advisor` (`active`);--> statement-breakpoint
CREATE INDEX `advisorCategory_categoryId_index` ON `advisorCategory` (`categoryId`);--> statement-breakpoint
CREATE INDEX `auditLog_actorUserId_index` ON `auditLog` (`actorUserId`);--> statement-breakpoint
CREATE INDEX `auditLog_entity_index` ON `auditLog` (`entityType`,`entityId`);--> statement-breakpoint
CREATE INDEX `availabilityException_advisor_date_index` ON `availabilityException` (`advisorId`,`date`);--> statement-breakpoint
CREATE INDEX `availabilityException_locationId_index` ON `availabilityException` (`locationId`);--> statement-breakpoint
CREATE INDEX `availabilityRule_advisor_weekday_index` ON `availabilityRule` (`advisorId`,`weekday`);--> statement-breakpoint
CREATE INDEX `availabilityRule_locationId_index` ON `availabilityRule` (`locationId`);--> statement-breakpoint
CREATE INDEX `booking_advisor_start_index` ON `booking` (`advisorId`,`startAt`);--> statement-breakpoint
CREATE INDEX `booking_studentEmail_index` ON `booking` (`studentEmail`);--> statement-breakpoint
CREATE INDEX `booking_locationId_index` ON `booking` (`locationId`);--> statement-breakpoint
CREATE INDEX `bookingSlot_bookingId_index` ON `bookingSlot` (`bookingId`);--> statement-breakpoint
CREATE INDEX `emailOutbox_status_sendAfter_index` ON `emailOutbox` (`status`,`sendAfter`);--> statement-breakpoint
CREATE INDEX `session_userId_index` ON `session` (`userId`);--> statement-breakpoint
CREATE INDEX `verification_identifier_index` ON `verification` (`identifier`);