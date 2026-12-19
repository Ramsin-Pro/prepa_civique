-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "scene_place" TEXT;

-- AlterTable
ALTER TABLE "revision_sheets" ADD COLUMN     "essentials" TEXT[] DEFAULT ARRAY[]::TEXT[];
