-- DropForeignKey
ALTER TABLE `on_boardings` DROP FOREIGN KEY `on_boardings_created_by_fkey`;

-- DropForeignKey
ALTER TABLE `on_boardings` DROP FOREIGN KEY `on_boardings_deleted_by_fkey`;

-- DropForeignKey
ALTER TABLE `on_boardings` DROP FOREIGN KEY `on_boardings_updated_by_fkey`;

-- AddForeignKey
ALTER TABLE `on_boardings` ADD CONSTRAINT `onboarding_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `on_boardings` ADD CONSTRAINT `onboarding_updated_by_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `on_boardings` ADD CONSTRAINT `onboarding_deleted_by_fk` FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_likes` ADD CONSTRAINT `cook_self_likes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
