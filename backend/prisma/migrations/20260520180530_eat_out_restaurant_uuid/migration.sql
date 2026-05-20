/*
  Warnings:

  - A unique constraint covering the columns `[eat_out_restaurant_uuid]` on the table `eat_out_restaurants` will be added. If there are existing duplicate values, this will fail.
  - The required column `eat_out_restaurant_uuid` was added to the `eat_out_restaurants` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.

*/
-- AlterTable
ALTER TABLE `eat_out_restaurants` ADD COLUMN `eat_out_restaurant_uuid` VARCHAR(191) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `eat_out_restaurants_eat_out_restaurant_uuid_key` ON `eat_out_restaurants`(`eat_out_restaurant_uuid`);
