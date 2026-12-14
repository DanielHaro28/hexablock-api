-- Add transaction-order visibility column for concurrent incremental level downloads (RN-COM-77, D-48)
ALTER TABLE "levels" ADD COLUMN "change_xid" XID8 NOT NULL DEFAULT pg_current_xact_id();

-- CreateIndex
CREATE INDEX "levels_game_id_topology_change_xid_change_seq_idx" ON "levels"("game_id", "topology", "change_xid", "change_seq");

-- Update trigger function so every UPDATE also refreshes change_xid alongside change_seq
CREATE OR REPLACE FUNCTION "levels_set_change_seq"() RETURNS TRIGGER AS $$
BEGIN
    NEW."change_xid" := pg_current_xact_id();
    NEW."change_seq" := nextval('levels_change_seq');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- CreateTable: preserved level reward entitlements when catalog definitions change (RN-COM-74, RN-ECO-12, RN-ECO-14)
CREATE TABLE "user_level_entitlements" (
    "user_id" UUID NOT NULL,
    "game_id" TEXT NOT NULL,
    "topology" TEXT NOT NULL,
    "level_id" TEXT NOT NULL,
    "variant" JSONB NOT NULL,
    "orders" INTEGER[] NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_level_entitlements_pkey" PRIMARY KEY ("user_id","game_id","topology","level_id")
);

-- AddForeignKey
ALTER TABLE "user_level_entitlements" ADD CONSTRAINT "user_level_entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
