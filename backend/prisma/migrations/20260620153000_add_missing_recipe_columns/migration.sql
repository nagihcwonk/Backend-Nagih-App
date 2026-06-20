SET @schema_name = DATABASE();

SET @cook_self_image_type_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @schema_name
    AND TABLE_NAME = 'cook_self_recipes'
    AND COLUMN_NAME = 'image_type'
);
SET @cook_self_image_type_sql = IF(
  @cook_self_image_type_exists = 0,
  'ALTER TABLE `cook_self_recipes` ADD COLUMN `image_type` VARCHAR(10) NOT NULL DEFAULT ''system''',
  'SELECT 1'
);
PREPARE cook_self_image_type_stmt FROM @cook_self_image_type_sql;
EXECUTE cook_self_image_type_stmt;
DEALLOCATE PREPARE cook_self_image_type_stmt;

SET @master_recipe_image_type_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @schema_name
    AND TABLE_NAME = 'master_cook_self_recipes'
    AND COLUMN_NAME = 'image_type'
);
SET @master_recipe_image_type_sql = IF(
  @master_recipe_image_type_exists = 0,
  'ALTER TABLE `master_cook_self_recipes` ADD COLUMN `image_type` VARCHAR(10) NOT NULL DEFAULT ''system''',
  'SELECT 1'
);
PREPARE master_recipe_image_type_stmt FROM @master_recipe_image_type_sql;
EXECUTE master_recipe_image_type_stmt;
DEALLOCATE PREPARE master_recipe_image_type_stmt;

SET @bookmark_recipe_source_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = @schema_name
    AND TABLE_NAME = 'bookmarks'
    AND COLUMN_NAME = 'recipe_source'
);
SET @bookmark_recipe_source_sql = IF(
  @bookmark_recipe_source_exists = 0,
  'ALTER TABLE `bookmarks` ADD COLUMN `recipe_source` VARCHAR(255) NULL',
  'SELECT 1'
);
PREPARE bookmark_recipe_source_stmt FROM @bookmark_recipe_source_sql;
EXECUTE bookmark_recipe_source_stmt;
DEALLOCATE PREPARE bookmark_recipe_source_stmt;
