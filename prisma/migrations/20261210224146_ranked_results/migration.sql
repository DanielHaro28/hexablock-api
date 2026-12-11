-- ECO-04: the result without powers (RN-COM-116), the only one the ranking reads (RN-COM-100) — ARQ-04-API §2.

-- AlterTable
ALTER TABLE "best_attempts" ADD COLUMN     "ranked_achieved_at" TIMESTAMPTZ(3),
ADD COLUMN     "ranked_moves" INTEGER,
ADD COLUMN     "ranked_score" INTEGER,
ADD COLUMN     "ranked_stars" INTEGER,
ADD COLUMN     "ranked_time_ms" INTEGER;

-- Hand-written part. Before this migration there were no powers, so every stored record and best attempt was
-- reached without them: each one is also the result without powers. The JSON of `progress` needs no change: a
-- section without `ranked` already means that its results are the ones without powers (progress.schema.json).
-- The integration test runs the statement between the two markers (test/integration/prisma/data-model.spec.ts).
-- copy-ranked-results:start
UPDATE "best_attempts"
SET "ranked_stars" = "stars",
    "ranked_time_ms" = "time_ms",
    "ranked_moves" = "moves",
    "ranked_score" = "score",
    "ranked_achieved_at" = "achieved_at";
-- copy-ranked-results:end
