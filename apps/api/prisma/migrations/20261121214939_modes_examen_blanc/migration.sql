-- CreateEnum
CREATE TYPE "ExamMode" AS ENUM ('REAL', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ExamTiming" AS ENUM ('STANDARD', 'EXTENDED', 'UNTIMED');

-- AlterTable
ALTER TABLE "exam_attempts" ADD COLUMN     "large_text" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mode" "ExamMode" NOT NULL DEFAULT 'REAL',
ADD COLUMN     "read_aloud" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "timing" "ExamTiming" NOT NULL DEFAULT 'STANDARD';
