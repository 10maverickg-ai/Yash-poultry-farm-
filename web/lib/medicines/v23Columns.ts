// V23 B: the three columns of migration 0056 (medicine_lines.deleted_at, vaccination_schedule.not_given_reason / not_given_at).
// Reads go through to_jsonb, so every screen works before 0056 is applied on a database; the two things that need the columns
// (removing a line entered by mistake, "Not given") say so in plain words until it is.
import type { PoolClient } from "pg";
import { pool } from "@/lib/db";

type Db = Pick<PoolClient, "query">;

/** SQL: the medicine line `alias` was not removed by mistake (works before migration 0056: no column = nothing removed). */
export const lineLive = (alias: string): string => `((to_jsonb(${alias}) ->> 'deleted_at') IS NULL)`;

export const NEEDS_0056 = "This needs the V23 database update (migration 0056) first. Nothing was changed.";

let seen = false;
/** Whether migration 0056 is in this database. Once it is there it stays. */
export async function hasMeds0056(db: Db = pool): Promise<boolean> {
  if (seen) return true;
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema()
        AND ((table_name = 'medicine_lines' AND column_name = 'deleted_at') OR (table_name = 'vaccination_schedule' AND column_name IN ('not_given_reason', 'not_given_at')))`
  );
  seen = Number(rows[0].n) === 3;
  return seen;
}
