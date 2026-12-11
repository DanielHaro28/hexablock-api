-- CreateTable
CREATE TABLE "spend_entries" (
    "user_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "jars" INTEGER NOT NULL,
    "units" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "spend_entries_pkey" PRIMARY KEY ("user_id","id")
);

-- AddForeignKey
ALTER TABLE "spend_entries" ADD CONSTRAINT "spend_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
