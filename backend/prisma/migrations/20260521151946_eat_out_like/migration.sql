-- AlterTable
ALTER TABLE `eat_out_likes` ADD COLUMN `eat_out_restaurant_id` BIGINT NULL;

-- AddForeignKey
ALTER TABLE `eat_out_likes` ADD CONSTRAINT `eat_out_likes_eat_out_restaurant_id_fkey` FOREIGN KEY (`eat_out_restaurant_id`) REFERENCES `eat_out_restaurants`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
