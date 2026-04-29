-- AlterTable
ALTER TABLE `restaurants` ADD COLUMN `google_place_id` VARCHAR(191) NULL,
    ADD COLUMN `rating` DOUBLE NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `master_taste_profile_eat_outs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `master_taste_profile_id` BIGINT NOT NULL,
    `eat_out_id` BIGINT NOT NULL,
    `rank` INTEGER NOT NULL DEFAULT 0,
    `match_score` DOUBLE NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `master_taste_profile_eat_outs_master_taste_profile_id_eat_ou_key`(`master_taste_profile_id`, `eat_out_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `master_taste_profile_eat_outs` ADD CONSTRAINT `master_taste_profile_eat_outs_master_taste_profile_id_fkey` FOREIGN KEY (`master_taste_profile_id`) REFERENCES `master_taste_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `master_taste_profile_eat_outs` ADD CONSTRAINT `master_taste_profile_eat_outs_eat_out_id_fkey` FOREIGN KEY (`eat_out_id`) REFERENCES `eat_outs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
