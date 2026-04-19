-- CreateTable
CREATE TABLE `taste_profile_recommendations` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `rec_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `recommendations` JSON NOT NULL,
    `generated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `taste_profile_recommendations_rec_uuid_key`(`rec_uuid`),
    UNIQUE INDEX `taste_profile_recommendations_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `taste_profile_recommendations` ADD CONSTRAINT `taste_profile_recommendations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
