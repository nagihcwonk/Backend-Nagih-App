/*
  Warnings:

  - You are about to drop the column `berbuah` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `comfortSeeker` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `gurihSavory` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `manis` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `pedas` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `precisionEater` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `rekomendasiJajanan` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `socialRiskTaker` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `summaryAI` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `tipeSelera` on the `taste_palettes` table. All the data in the column will be lost.
  - You are about to drop the column `toleransiAromaKuat` on the `taste_palettes` table. All the data in the column will be lost.
  - Added the required column `snack_recommendations` to the `taste_palettes` table without a default value. This is not possible if the table is not empty.
  - Added the required column `taste_type` to the `taste_palettes` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `taste_palettes` DROP COLUMN `berbuah`,
    DROP COLUMN `comfortSeeker`,
    DROP COLUMN `gurihSavory`,
    DROP COLUMN `manis`,
    DROP COLUMN `pedas`,
    DROP COLUMN `precisionEater`,
    DROP COLUMN `rekomendasiJajanan`,
    DROP COLUMN `socialRiskTaker`,
    DROP COLUMN `summaryAI`,
    DROP COLUMN `tipeSelera`,
    DROP COLUMN `toleransiAromaKuat`,
    ADD COLUMN `bear_fruit` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `comfort_seeker` TEXT NULL,
    ADD COLUMN `precision_eater` TEXT NULL,
    ADD COLUMN `savory` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `snack_recommendations` JSON NOT NULL,
    ADD COLUMN `social_risk_taker` TEXT NULL,
    ADD COLUMN `spicy` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `strong_odor_tolerance` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `summary_ai` TEXT NULL,
    ADD COLUMN `sweet` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `taste_type` JSON NOT NULL;
