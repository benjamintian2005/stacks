-- Every experience belongs to a page now, also the ones people described in their own words.
-- Additive: nothing is dropped and no title changes.

-- AlterTable
ALTER TABLE "Experience" ADD COLUMN     "verb" TEXT;

-- AlterTable
ALTER TABLE "Thing" ADD COLUMN     "verb" TEXT;

-- CreateTable
CREATE TABLE "AiUse" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AiUse_pkey" PRIMARY KEY ("userId","day")
);

-- Same words, same page: the way didKey() in lib/suggest/verbs.ts names them.
UPDATE "Experience"
SET "catalogKey" = left('did:' || coalesce(
  nullif(
    regexp_replace(
      trim(both '-' FROM regexp_replace(
        trim(both '-' FROM regexp_replace(
          lower(replace(regexp_replace("title", '[''’.]', '', 'g'), '&', ' and ')),
          '[^[:alnum:]]+', '-', 'g')),
        '(^|-)(a|an|the|my|some)(?=-)', '', 'g')),
      '([^-]{2}[^-]*[^s-]|[^-]{2}[^s-])s(?=-|$)', '\1', 'g'),
    ''),
  "id"), 200)
WHERE "catalogKey" IS NULL;

INSERT INTO "Thing" ("key", "title", "category")
SELECT DISTINCT ON ("catalogKey") "catalogKey", "title", "category"
FROM "Experience"
WHERE "catalogKey" LIKE 'did:%'
ORDER BY "catalogKey", "createdAt"
ON CONFLICT ("key") DO NOTHING;
