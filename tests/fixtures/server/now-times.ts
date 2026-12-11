// A server-rendered endpoint for tests/e2e/home-about-seeded.spec.ts, copied into the fixture site only
// (scripts/build-fixture-site.ts), never into the production or preview-deploy build (tests/build/
// production-build.test.ts). The home page's Now date and order come from the entry's own times
// (`published_at`, `updated_at`), which the seed cannot set (it stamps the seeding moment), so the setup
// project calls `POST /now-times/` after seeding. It writes the same fixed times on every call, so a reused
// server is fine (spec 061, plan Decision 4).
export const prerender = false;
import type { APIRoute } from "astro";
import { getDb } from "emdash/runtime";

const TIMES: { slug: string; at: string }[] = [
  { slug: "now", at: "2026-01-15T00:00:00.000Z" },
  { slug: "now-older", at: "2025-06-01T00:00:00.000Z" },
  { slug: "now-draft", at: "2026-03-01T00:00:00.000Z" },
];

type Update = {
  updateTable(table: string): {
    set(values: { published_at: string; updated_at: string }): { where(column: string, op: string, value: string): { executeTakeFirst(): Promise<{ numUpdatedRows: bigint }> } };
  };
};

export const POST: APIRoute = async () => {
  const db = (await getDb()) as unknown as Update;
  for (const { slug, at } of TIMES) {
    const result = await db.updateTable("ec_now").set({ published_at: at, updated_at: at }).where("slug", "=", slug).executeTakeFirst();
    if (result.numUpdatedRows === 0n) return new Response(`no such entry now/${slug}`, { status: 404 });
  }
  return Response.json({ written: TIMES.map((time) => time.slug) });
};
