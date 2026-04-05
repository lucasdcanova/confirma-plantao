-- CreateTable
CREATE TABLE "location_professionals" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "location_professionals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "location_professionals_userId_idx" ON "location_professionals"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "location_professionals_locationId_userId_key" ON "location_professionals"("locationId", "userId");

-- AddForeignKey
ALTER TABLE "location_professionals" ADD CONSTRAINT "location_professionals_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_professionals" ADD CONSTRAINT "location_professionals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
