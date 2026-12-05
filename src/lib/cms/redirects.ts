// EmDash's redirect record, read only (FR-003b; data-model.md 3). A renamed post that a reading path
// or a career step still names is followed through it. The site never writes this table. The query is
// EmDash's own `getDb()` (from `emdash/runtime`; the main entry does not export it) with a plain select: the redirect repository offers no "all enabled rows"
// read, and one query keeps the cost of a list at a single round trip.
import { getDb } from "emdash/runtime";

export interface RedirectRow {
  source: string;
  destination: string;
}

/** Every enabled redirect, source and destination only, in one query. */
export async function readPostRedirects(): Promise<RedirectRow[]> {
  const db = await getDb();
  const rows = await db.selectFrom("_emdash_redirects").select(["source", "destination"]).where("enabled", "=", 1).execute();
  return rows.map((row) => ({ source: row.source, destination: row.destination }));
}
