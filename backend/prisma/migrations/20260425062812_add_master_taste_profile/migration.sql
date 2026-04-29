-- CreateTable
CREATE TABLE `master_taste_profiles` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `master_uuid` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `spicy` DOUBLE NOT NULL,
    `savory` DOUBLE NOT NULL,
    `bear_fruit` DOUBLE NOT NULL,
    `sweet` DOUBLE NOT NULL,
    `strong_odor` DOUBLE NOT NULL,
    `tolerance` DOUBLE NOT NULL DEFAULT 2.0,
    `recommendations` JSON NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `source` VARCHAR(191) NOT NULL DEFAULT 'manual',
    `created_by` BIGINT NULL,
    `updated_by` BIGINT NULL,
    `deleted_by` BIGINT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `master_taste_profiles_master_uuid_key`(`master_uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `master_taste_profiles` ADD CONSTRAINT `master_taste_profiles_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `master_taste_profiles` ADD CONSTRAINT `master_taste_profiles_updated_by_fkey` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `master_taste_profiles` ADD CONSTRAINT `master_taste_profiles_deleted_by_fkey` FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
