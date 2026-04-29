-- CreateTable
CREATE TABLE `cook_self_likes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `like_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `recipe_id` BIGINT NOT NULL,
    `is_liked` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cook_self_likes_like_uuid_key`(`like_uuid`),
    UNIQUE INDEX `cook_self_likes_user_id_recipe_id_key`(`user_id`, `recipe_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cook_self_histories` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `history_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `recipe_id` BIGINT NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cook_self_histories_history_uuid_key`(`history_uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cook_self_likes` ADD CONSTRAINT `cook_self_likes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_likes` ADD CONSTRAINT `cook_self_likes_recipe_id_fkey` FOREIGN KEY (`recipe_id`) REFERENCES `cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_histories` ADD CONSTRAINT `cook_self_histories_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cook_self_histories` ADD CONSTRAINT `cook_self_histories_recipe_id_fkey` FOREIGN KEY (`recipe_id`) REFERENCES `cook_self_recipes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
