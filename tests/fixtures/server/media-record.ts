// A server-rendered endpoint for tests/e2e/posts-seeded.spec.ts, copied into the fixture site only
// (scripts/build-fixture-site.ts), never into the production or preview-deploy build (tests/build/
// production-build.test.ts). EmDash's seed format cannot express a picture block that names a media record
// and carries no size (a `$media` entry is always measured, and the seed has no way to name the row it
// makes), so the setup project calls `POST /media-record/` after seeding. It inserts the one `media` row
// that fixture-post-11's unsized picture names (`asset._ref` "fixture-unsized-picture"), 2400 x 1200,
// and does nothing when the row is already there, so a reused server is fine (issue #244).
export const prerender = false;
import type { APIRoute } from "astro";
import { getDb } from "emdash/runtime";

const ROW = {
  id: "fixture-unsized-picture",
  filename: "fixture-post-11.png",
  mime_type: "image/png",
  width: 2400,
  height: 1200,
  storage_key: "fixture-post-11.png",
  status: "ready",
};

type Insert = {
  insertInto(table: string): {
    values(row: typeof ROW): { onConflict(build: (oc: { column(c: string): { doNothing(): unknown } }) => unknown): { execute(): Promise<unknown> } };
  };
};

export const POST: APIRoute = async () => {
  const db = (await getDb()) as unknown as Insert;
  await db
    .insertInto("media")
    .values(ROW)
    .onConflict((oc) => oc.column("id").doNothing())
    .execute();
  return Response.json({ id: ROW.id });
};
