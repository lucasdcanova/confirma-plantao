-- CreateTable: schedule_coverage_blocks
CREATE TABLE "schedule_coverage_blocks" (
  "id" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "label" TEXT,
  "specialty" TEXT,
  "coverageMode" "ScheduleCoverageMode" NOT NULL DEFAULT 'FULL_DAY',
  "coverageStartTime" TEXT,
  "coverageEndTime" TEXT,
  "shiftDurationHours" INTEGER NOT NULL,
  "professionalsPerShift" INTEGER NOT NULL DEFAULT 1,
  "shiftValue" INTEGER NOT NULL DEFAULT 140000,
  "orderIndex" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "schedule_coverage_blocks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "schedule_coverage_blocks_scheduleId_idx" ON "schedule_coverage_blocks"("scheduleId");

ALTER TABLE "schedule_coverage_blocks"
  ADD CONSTRAINT "schedule_coverage_blocks_scheduleId_fkey"
  FOREIGN KEY ("scheduleId") REFERENCES "schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: adicionar coverageBlockId em shifts
ALTER TABLE "shifts" ADD COLUMN "coverageBlockId" TEXT;

CREATE INDEX "shifts_coverageBlockId_idx" ON "shifts"("coverageBlockId");

ALTER TABLE "shifts"
  ADD CONSTRAINT "shifts_coverageBlockId_fkey"
  FOREIGN KEY ("coverageBlockId") REFERENCES "schedule_coverage_blocks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data migration: criar 1 bloco para cada Schedule existente usando os valores atuais
INSERT INTO "schedule_coverage_blocks" (
  "id",
  "scheduleId",
  "coverageMode",
  "coverageStartTime",
  "coverageEndTime",
  "shiftDurationHours",
  "professionalsPerShift",
  "shiftValue",
  "orderIndex",
  "createdAt",
  "updatedAt"
)
SELECT
  'blk_' || substr(md5(random()::text || clock_timestamp()::text), 1, 20) || "id",
  "id",
  "coverageMode",
  "coverageStartTime",
  "coverageEndTime",
  COALESCE("shiftDurationHours", 12),
  COALESCE("professionalsPerShift", 1),
  COALESCE("shiftValue", 140000),
  0,
  NOW(),
  NOW()
FROM "schedules";

-- Associar shifts BASE existentes ao bloco da escala (único bloco por enquanto)
UPDATE "shifts" AS s
SET "coverageBlockId" = b."id"
FROM "schedule_coverage_blocks" AS b
WHERE s."scheduleId" = b."scheduleId"
  AND s."source" = 'BASE';

-- Remover colunas escalares de schedules (agora vivem em schedule_coverage_blocks)
ALTER TABLE "schedules" DROP COLUMN "coverageMode";
ALTER TABLE "schedules" DROP COLUMN "coverageStartTime";
ALTER TABLE "schedules" DROP COLUMN "coverageEndTime";
ALTER TABLE "schedules" DROP COLUMN "shiftDurationHours";
ALTER TABLE "schedules" DROP COLUMN "professionalsPerShift";
ALTER TABLE "schedules" DROP COLUMN "shiftValue";
