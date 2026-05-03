/*
  Warnings:

  - You are about to drop the column `recipe_id` on the `cook_self_histories` table. All the data in the column will be lost.
  - You are about to drop the column `recipe_id` on the `cook_self_likes` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[user_id,master_recipe_id,user_recipe_id]` on the table `cook_self_likes` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE `cook_self_histories` DROP FOREIGN KEY `cook_self_histories_recipe_id_fkey`;

-- DropForeignKey
ALTER TABLE `cook_self_likes` DROP FOREIGN KEY `cook_self_likes_recipe_id_fkey`;

-- DropForeignKey
ALTER TABLE `cook_self_likes` DROP FOREIGN KEY `cook_self_likes_user_id_fkey`;

-- DropIndex
DROP INDEX `cook_self_histories_recipe_id_fkey` ON `cook_self_histories`;

-- DropIndex
DROP INDEX `cook_self_likes_recipe_id_fkey` ON `cook_self_likes`;

-- DropIndex
DROP INDEX `cook_self_likes_user_id_recipe_id_key` ON `cook_self_likes`;

-- AlterTable
ALTER TABLE `cook_self_histories` DROP COLUMN `recipe_id`,
    ADD COLUMN `master_recipe_id` BIGINT NULL,
    ADD COLUMN `user_recipe_id` BIGINT NULL;

-- AlterTable
ALTER TABLE `cook_self_likes` DROP COLUMN `recipe_id`,
    ADD COLUMN `master_recipe_id` BIGINT NULL,
    ADD COLUMN `user_recipe_id` BIGINT NULL;

-- CreateTable
CREATE TABLE `master_cook_self_recipes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `recipe_uuid` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `category` JSON NOT NULL,
    `description` TEXT NOT NULL,
    `image_url` VARCHAR(191) NULL,
    `meta` JSON NOT NULL,
    `ingredients` JSON NOT NULL,
    `steps` JSON NOT NULL,
    `flavour` JSON NOT NULL,
    `rating` DOUBLE NOT NULL DEFAULT 0,
    `source` VARCHAR(191) NOT NULL DEFAULT 'system_generated',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `master_cook_self_recipes_recipe_uuid_key`(`recipe_uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_cook_self_progresses` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `progress_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `master_recipe_id` BIGINT NOT NULL,
    `checked_ingredients` JSON NOT NULL,
    `done_steps` JSON NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'in_progress',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_cook_self_progresses_progress_uuid_key`(`progress_uuid`),
    UNIQUE INDEX `user_cook_self_progresses_user_id_master_recipe_id_key`(`user_id`, `master_recipe_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `cook_self_likes_user_id_master_recipe_id_user_recipe_id_key` ON `cook_self_likes`(`user_id`, `master_recipe_id`, `user_recipe_id`);

-- AddForeignKey
ALTER TABLE `cook_self_likes` ADD CONSTRAINT `cook_self_likes_master_recipe_id_fkey` FOREIGN KEY (`master_recipe_id`) REFERENCES `master_cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_likes` ADD CONSTRAINT `cook_self_likes_user_recipe_id_fkey` FOREIGN KEY (`user_recipe_id`) REFERENCES `cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_histories` ADD CONSTRAINT `cook_self_histories_master_recipe_id_fkey` FOREIGN KEY (`master_recipe_id`) REFERENCES `master_cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_histories` ADD CONSTRAINT `cook_self_histories_user_recipe_id_fkey` FOREIGN KEY (`user_recipe_id`) REFERENCES `cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_cook_self_progresses` ADD CONSTRAINT `user_cook_self_progresses_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_cook_self_progresses` ADD CONSTRAINT `user_cook_self_progresses_master_recipe_id_fkey` FOREIGN KEY (`master_recipe_id`) REFERENCES `master_cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
