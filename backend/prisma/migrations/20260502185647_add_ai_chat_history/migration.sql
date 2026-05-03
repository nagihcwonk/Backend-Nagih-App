-- CreateTable
CREATE TABLE `ai_chat_histories` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `chat_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `session_id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `intent` VARCHAR(191) NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ai_chat_histories_chat_uuid_key`(`chat_uuid`),
    INDEX `ai_chat_histories_user_id_session_id_idx`(`user_id`, `session_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ai_chat_histories` ADD CONSTRAINT `ai_chat_histories_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
