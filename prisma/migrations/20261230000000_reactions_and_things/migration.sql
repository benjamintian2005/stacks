-- Instead of typing a 1-10 rating you say whether you liked something, and matchups work out the score.
-- Nothing is dropped: the old "rating" column stays as it was, it just isn't used any more.

-- CreateEnum. The order matters: it is also the order of the stack, best first.
CREATE TYPE "Reaction" AS ENUM ('LIKED', 'FINE', 'DISLIKED');

-- AlterTable
ALTER TABLE "Experience" ADD COLUMN     "reaction" "Reaction",
ADD COLUMN     "score" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "areaLat" DOUBLE PRECISION,
ADD COLUMN     "areaLng" DOUBLE PRECISION,
ADD COLUMN     "areaName" TEXT;

-- CreateTable
CREATE TABLE "Thing" (
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "category" "ExperienceCategory" NOT NULL,
    "date" TEXT,
    "location" TEXT,
    "imageUrl" TEXT,
    "about" TEXT,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Thing_pkey" PRIMARY KEY ("key")
);

-- CreateIndex. Pattern ops so that "all nights of this tour" (LIKE 'key:%') can use it too.
CREATE INDEX "Experience_catalogKey_idx" ON "Experience"("catalogKey" text_pattern_ops);

-- CreateIndex
CREATE INDEX "Experience_createdAt_idx" ON "Experience"("createdAt");

-- CreateIndex
CREATE INDEX "Profile_areaLat_areaLng_idx" ON "Profile"("areaLat", "areaLng");

-- Ratings given so far become reactions.
UPDATE "Experience"
SET "reaction" = (CASE WHEN "rating" >= 7 THEN 'LIKED' WHEN "rating" >= 4 THEN 'FINE' ELSE 'DISLIKED' END)::"Reaction"
WHERE "rating" IS NOT NULL;

-- Then every stack is put in order again and scored by position, the same way lib/ranking.ts does it.
WITH placed AS (
  SELECT
    "id",
    "reaction",
    row_number() OVER (PARTITION BY "userId" ORDER BY "reaction", "rankOrder", "createdAt" DESC) - 1 AS place,
    row_number() OVER (PARTITION BY "userId", "reaction" ORDER BY "rankOrder", "createdAt" DESC) - 0.5 AS position,
    count(*) OVER (PARTITION BY "userId", "reaction") AS size
  FROM "Experience"
  WHERE "reaction" IS NOT NULL
)
UPDATE "Experience" AS e
SET
  "rankOrder" = placed.place,
  "score" = round(
    CASE placed."reaction"
      WHEN 'LIKED' THEN 10 - 3.3 * placed.position / placed.size
      WHEN 'FINE' THEN 6.6 - 3.2 * placed.position / placed.size
      ELSE 3.3 - 3.3 * placed.position / placed.size
    END, 1)
FROM placed
WHERE e."id" = placed."id";

-- Everything logged so far that has a known identity gets its own page.
INSERT INTO "Thing" ("key", "title", "category", "location")
SELECT DISTINCT ON ("catalogKey") "catalogKey", "title", "category", "location"
FROM "Experience"
WHERE "catalogKey" IS NOT NULL
ORDER BY "catalogKey", "createdAt";
