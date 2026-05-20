/*
  Warnings:

  - A unique constraint covering the columns `[user_id,type,eat_out_restaurant_id]` on the table `bookmarks` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `bookmarks` ADD COLUMN `eat_out_restaurant_id` BIGINT NULL,
    MODIFY `reference_id` BIGINT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `bookmarks_user_id_type_eat_out_restaurant_id_key` ON `bookmarks`(`user_id`, `type`, `eat_out_restaurant_id`);

-- AddForeignKey
ALTER TABLE `bookmarks` ADD CONSTRAINT `bookmarks_eat_out_restaurant_id_fkey` FOREIGN KEY (`eat_out_restaurant_id`) REFERENCES `eat_out_restaurants`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
