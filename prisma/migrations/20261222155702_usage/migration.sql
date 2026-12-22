-- CreateTable
CREATE TABLE "usage" (
    "day" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "usage_pkey" PRIMARY KEY ("day","key")
);
