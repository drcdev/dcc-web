// The live `career_posts` links of every published step, in one query of EmDash's link table (slice 11, research
// R2, SC6). EmDash's query functions resolve a relation one entry at a time, which would cost a query per step.
// The link names the post's translation group, so a renamed post needs no redirect. The ordering is done in
// SQL: the rows come back by step, picked order, then link id.
import { getDb } from "emdash/runtime";

/**
 * The live `career_posts` links of the given step groups, in one query: step group to post groups in picked
 * order. A step with no links has no key.
 */
export async function readCareerLinks(stepGroups: readonly string[]): Promise<Map<string, string[]>> {
  const links = new Map<string, string[]>();
  if (stepGroups.length === 0) return links;
  const db = await getDb();
  const rows = await db
    .selectFrom("_emdash_content_references as r")
    .innerJoin("_emdash_relations as rel", "rel.id", "r.relation_id")
    .select(["r.parent_group", "r.child_group", "r.sort_order"])
    .where("rel.slug", "=", "career_posts")
    .where("r.parent_group", "in", [...stepGroups])
    .orderBy("r.parent_group")
    .orderBy("r.sort_order")
    .orderBy("r.id")
    .execute();
  for (const row of rows) {
    const list = links.get(row.parent_group);
    if (list) list.push(row.child_group);
    else links.set(row.parent_group, [row.child_group]);
  }
  return links;
}
