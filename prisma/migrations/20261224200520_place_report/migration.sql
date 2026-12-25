-- CreateTable
CREATE TABLE "place_reports" (
    "place_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "last_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "place_reports_pkey" PRIMARY KEY ("place_id","kind")
);
