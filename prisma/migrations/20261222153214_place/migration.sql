-- CreateTable
CREATE TABLE "places" (
    "content_id" TEXT NOT NULL,
    "type_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "category_code" TEXT NOT NULL,
    "image_url" TEXT,
    "image_license" TEXT,
    "hours_text" TEXT,
    "rest_text" TEXT,
    "modified_time" TEXT NOT NULL,
    "detail_modified_time" TEXT,
    "last_seen_at" TIMESTAMPTZ NOT NULL,
    "gone" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "places_pkey" PRIMARY KEY ("content_id")
);

-- CreateIndex
CREATE INDEX "places_lat_lng_idx" ON "places"("lat", "lng");
