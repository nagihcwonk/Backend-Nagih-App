/*
  Warnings:

  - A unique constraint covering the columns `[user_id,master_recipe_id]` on the table `cook_self_likes` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[user_id,user_recipe_id]` on the table `cook_self_likes` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE `cook_self_likes` DROP FOREIGN KEY `cook_self_likes_user_id_fkey`;

-- DropIndex
DROP INDEX `cook_self_likes_user_id_master_recipe_id_user_recipe_id_key` ON `cook_self_likes`;

-- CreateIndex
CREATE UNIQUE INDEX `cook_self_likes_user_id_master_recipe_id_key` ON `cook_self_likes`(`user_id`, `master_recipe_id`);

-- CreateIndex
CREATE UNIQUE INDEX `cook_self_likes_user_id_user_recipe_id_key` ON `cook_self_likes`(`user_id`, `user_recipe_id`);
