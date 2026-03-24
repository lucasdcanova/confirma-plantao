CREATE TYPE "ShiftSource" AS ENUM ('BASE', 'EXTRA');

ALTER TABLE "shifts"
ADD COLUMN "source" "ShiftSource" NOT NULL DEFAULT 'EXTRA';

CREATE INDEX "shifts_scheduleId_source_idx" ON "shifts"("scheduleId", "source");
