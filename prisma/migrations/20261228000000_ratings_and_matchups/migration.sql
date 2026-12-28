-- Additive only: existing experiences keep all their data and start out unrated and unranked.

-- CreateEnum
CREATE TYPE "ExperienceCategory" AS ENUM ('SPORTS', 'MUSIC', 'STAGE', 'OUTDOORS', 'PLACES', 'FOOD', 'OTHER');

-- AlterTable
ALTER TABLE "Experience" ADD COLUMN     "catalogKey" TEXT,
ADD COLUMN     "category" "ExperienceCategory" NOT NULL DEFAULT 'OTHER',
ADD COLUMN     "rankOrder" INTEGER,
ADD COLUMN     "rating" INTEGER;

-- CreateTable
CREATE TABLE "Matchup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "winnerId" TEXT NOT NULL,
    "loserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Matchup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Matchup_userId_createdAt_idx" ON "Matchup"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Matchup_winnerId_idx" ON "Matchup"("winnerId");

-- CreateIndex
CREATE INDEX "Matchup_loserId_idx" ON "Matchup"("loserId");

-- CreateIndex
CREATE INDEX "Experience_userId_rankOrder_idx" ON "Experience"("userId", "rankOrder");

-- AddForeignKey
ALTER TABLE "Matchup" ADD CONSTRAINT "Matchup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Matchup" ADD CONSTRAINT "Matchup_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "Experience"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Matchup" ADD CONSTRAINT "Matchup_loserId_fkey" FOREIGN KEY ("loserId") REFERENCES "Experience"("id") ON DELETE CASCADE ON UPDATE CASCADE;
