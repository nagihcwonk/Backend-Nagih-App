-- AlterTable
ALTER TABLE `users` ADD COLUMN `refreshToken` TEXT NULL,
    ADD COLUMN `status` VARCHAR(191) NOT NULL DEFAULT 'active';
