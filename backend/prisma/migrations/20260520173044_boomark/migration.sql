-- CreateTable
CREATE TABLE `bookmarks` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `bookmark_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `reference_id` BIGINT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `bookmarks_bookmark_uuid_key`(`bookmark_uuid`),
    INDEX `bookmarks_user_id_type_idx`(`user_id`, `type`),
    UNIQUE INDEX `bookmarks_user_id_type_reference_id_key`(`user_id`, `type`, `reference_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bookmarks` ADD CONSTRAINT `bookmarks_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
