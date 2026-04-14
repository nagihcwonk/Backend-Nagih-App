-- CreateTable
CREATE TABLE `eat_out_likes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `like_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `eat_out_id` BIGINT NOT NULL,
    `is_liked` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `eat_out_likes_like_uuid_key`(`like_uuid`),
    UNIQUE INDEX `eat_out_likes_user_id_eat_out_id_key`(`user_id`, `eat_out_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `eat_out_histories` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `history_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `eat_out_id` BIGINT NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `eat_out_histories_history_uuid_key`(`history_uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `eat_out_likes` ADD CONSTRAINT `eat_out_likes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `eat_out_likes` ADD CONSTRAINT `eat_out_likes_eat_out_id_fkey` FOREIGN KEY (`eat_out_id`) REFERENCES `eat_outs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `eat_out_histories` ADD CONSTRAINT `eat_out_histories_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `eat_out_histories` ADD CONSTRAINT `eat_out_histories_eat_out_id_fkey` FOREIGN KEY (`eat_out_id`) REFERENCES `eat_outs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
