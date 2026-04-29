-- CreateTable
CREATE TABLE `cook_self_recipes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `recipe_uuid` VARCHAR(191) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `session_id` VARCHAR(191) NOT NULL,
    `request_message` VARCHAR(191) NOT NULL,
    `recipes` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cook_self_recipes_recipe_uuid_key`(`recipe_uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cook_self_recipes` ADD CONSTRAINT `cook_self_recipes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
