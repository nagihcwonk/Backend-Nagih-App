/*
  Warnings:

  - A unique constraint covering the columns `[eat_out_uuid]` on the table `eat_outs` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[restaurant_uuid]` on the table `restaurants` will be added. If there are existing duplicate values, this will fail.
  - The required column `eat_out_uuid` was added to the `eat_outs` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.
  - The required column `restaurant_uuid` was added to the `restaurants` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.

*/
-- AlterTable
ALTER TABLE `eat_outs` ADD COLUMN `eat_out_uuid` VARCHAR(191) NOT NULL;

-- AlterTable
ALTER TABLE `restaurants` ADD COLUMN `restaurant_uuid` VARCHAR(191) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `eat_outs_eat_out_uuid_key` ON `eat_outs`(`eat_out_uuid`);

-- CreateIndex
CREATE UNIQUE INDEX `restaurants_restaurant_uuid_key` ON `restaurants`(`restaurant_uuid`);
