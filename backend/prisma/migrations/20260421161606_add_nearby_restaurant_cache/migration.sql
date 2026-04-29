-- CreateTable
CREATE TABLE `nearby_restaurant_caches` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `cache_uuid` VARCHAR(191) NOT NULL,
    `keyword` VARCHAR(191) NOT NULL,
    `lat` DOUBLE NOT NULL,
    `long` DOUBLE NOT NULL,
    `radius_m` INTEGER NOT NULL,
    `results` JSON NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nearby_restaurant_caches_cache_uuid_key`(`cache_uuid`),
    UNIQUE INDEX `nearby_restaurant_caches_keyword_lat_long_radius_m_key`(`keyword`, `lat`, `long`, `radius_m`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
