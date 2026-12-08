// A server-rendered endpoint for tests/e2e/posts-preview-seeded.spec.ts, copied into the fixture site only
// (scripts/build-fixture-site.ts), never into the production or preview-deploy build (tests/build/
// production-build.test.ts). A seeded draft's id is a ULID made at seed time, so only the server can sign a
// link for it. `GET /preview-link/?slug=<slug>[&collection=posts|projects|pages][&expiresIn=<seconds, may be negative>]` answers JSON
// `{ "path": "/writing/<slug>/?_preview=<token>" }`, signed through EmDash's own `generatePreviewToken`
// with the fixture's fixed `EMDASH_PREVIEW_SECRET` (a test constant in the generated wrangler config, the
// same value EmDash's request middleware verifies with), so a link made here is one the site accepts and
// an altered or expired one is not.
export const prerender = false;
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { generatePreviewToken } from "emdash";
import { getDb } from "emdash/runtime";

// `byId` is for a collection whose draft EmDash's admin previews at `/<collection>/<id>/` (pages, slice 9
// R5): the address carries the entry id, not the slug.
const COLLECTIONS: Record<string, { table: string; prefix: string; byId?: boolean }> = {
  posts: { table: "ec_posts", prefix: "/writing" },
  projects: { table: "ec_projects", prefix: "/projects" },
  pages: { table: "ec_pages", prefix: "/pages", byId: true },
};

export const GET: APIRoute = async ({ url }) => {
  const collection = COLLECTIONS[url.searchParams.get("collection") ?? "posts"];
  if (!collection) return new Response("no such collection", { status: 400 });
  const slug = url.searchParams.get("slug") ?? "";
  const expires = url.searchParams.get("expiresIn");
  const secret = (env as unknown as Record<string, unknown>).EMDASH_PREVIEW_SECRET;
  if (typeof secret !== "string" || secret === "") return new Response("no preview secret", { status: 500 });
  const db = await getDb();
  // The collection table holds the draft too; the seeded id is not the slug.
  const row = await (db as unknown as { selectFrom(table: string): { select(c: string): { where(c: string, op: string, v: string): { executeTakeFirst(): Promise<{ id: string } | undefined> } } } })
    .selectFrom(collection.table)
    .select("id")
    .where("slug", "=", slug)
    .executeTakeFirst();
  if (!row) return new Response("no such entry", { status: 404 });
  const token = await generatePreviewToken({
    contentId: `${url.searchParams.get("collection") ?? "posts"}:${row.id}`,
    secret,
    ...(expires === null ? {} : { expiresIn: Number(expires) }),
  });
  return Response.json({ path: `${collection.prefix}/${collection.byId ? row.id : slug}/?_preview=${token}`, id: row.id });
};
