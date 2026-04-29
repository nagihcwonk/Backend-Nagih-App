/*
  Warnings:

  - A unique constraint covering the columns `[user_id,eat_out_id,mode]` on the table `eat_out_likes` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE `eat_out_likes` DROP FOREIGN KEY `eat_out_likes_user_id_fkey`;

-- DropIndex
DROP INDEX `eat_out_likes_user_id_eat_out_id_key` ON `eat_out_likes`;

-- CreateIndex
CREATE UNIQUE INDEX `eat_out_likes_user_id_eat_out_id_mode_key` ON `eat_out_likes`(`user_id`, `eat_out_id`, `mode`);
