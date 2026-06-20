-- CreateTable
CREATE TABLE `feedbacks` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `feedback_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `feedback` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `feedbacks_feedback_uuid_key`(`feedback_uuid`),
    INDEX `feedbacks_user_id_created_at_idx`(`user_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `feedbacks` ADD CONSTRAINT `feedbacks_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
