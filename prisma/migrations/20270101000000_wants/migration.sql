-- CreateTable
CREATE TABLE "Want" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "location" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Want_pkey" PRIMARY KEY ("userId","key")
);

-- CreateIndex
CREATE INDEX "Want_key_idx" ON "Want"("key");

-- AddForeignKey
ALTER TABLE "Want" ADD CONSTRAINT "Want_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
