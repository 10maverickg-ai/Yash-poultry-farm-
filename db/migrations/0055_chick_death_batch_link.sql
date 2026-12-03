-- V22b: chick deaths by batch, not by the line they were written on.
-- The register writes a batch's chick deaths on a line whose name changes as the birds grow (Anil farm: the batch that
-- arrived 14 Sep 2026 is written "Chicks" until 16 Nov and "Grower" from 17 Nov), and the same name can belong to another
-- batch (an older "Grower" batch left by 5 Nov). So the app does not work out a batch from the written name: each death row
-- can carry the batch it belongs to, set when the owner confirms it on Flocks → Chick batches.
-- Additive only: ONE new nullable column and its index on chick_daily_mortality. No row is changed, no death number is
-- touched (the register's numbers stay the truth); a row with no batch stays valid and is shown as "no batch card".
-- No RLS change. IF NOT EXISTS, so running it twice changes nothing.
-- LIVE: not applied by this branch. The app works before it is applied (it reads the column only when it exists and
-- says so on the Chick batches screen); linking a row to a batch needs it.

BEGIN;
ALTER TABLE chick_daily_mortality ADD COLUMN IF NOT EXISTS chick_batch_id bigint REFERENCES chick_batches(id);
CREATE INDEX IF NOT EXISTS chick_daily_mortality_batch_idx ON chick_daily_mortality (chick_batch_id) WHERE chick_batch_id IS NOT NULL;
COMMIT;
