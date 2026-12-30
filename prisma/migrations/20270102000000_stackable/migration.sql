-- AlterTable
ALTER TABLE "Thing" ADD COLUMN     "passed" BOOLEAN NOT NULL DEFAULT false;

-- "Sam logged beach day" is now "Sam stacked beach day".
UPDATE "Experience" SET "verb" = 'stacked' WHERE "verb" = 'logged';
UPDATE "Thing" SET "verb" = 'stacked' WHERE "verb" = 'logged';
