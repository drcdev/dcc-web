// A server-rendered endpoint for tests/e2e/seo-seeded.spec.ts, copied into the fixture site only
// (scripts/build-fixture-site.ts), never into the production or preview-deploy build (tests/build/
// production-build.test.ts). EmDash's seed format has no per-entry SEO values, so the setup project calls
// `POST /seo-panel/` after seeding. It writes the panel through EmDash's own `handleContentUpdate` (a `seo`-only
// update, as the admin's panel save is) for a fixed list of fixture entries. Every call writes the same values, so
// a reused server is fine (spec 058, plan Decision 1). It answers each entry's status and draft state so a test can
// see that a panel write left a published entry published.
export const prerender = false;
import type { APIRoute } from "astro";
import { handleContentUpdate } from "emdash";
import { getDb } from "emdash/runtime";

type Panel = { title?: string; description?: string; image?: string; canonical?: string; noIndex?: boolean };

// The picture is the media record /media-record/ makes (storage key fixture-post-11.png, 2400 x 1200), so the
// route must run after it.
const ENTRIES: { collection: "posts" | "pages" | "projects"; slug: string; seo: Panel }[] = [
  {
    collection: "posts",
    slug: "fixture-post-12",
    seo: {
      title: "Panel title for post 12",
      description: "Panel description for post 12.",
      image: "/_emdash/api/media/file/fixture-post-11.png",
    },
  },
  {
    collection: "pages",
    slug: "fixture-no-alt-page",
    seo: { description: "Panel description for the page with no alt text.", canonical: "/fixture-no-alt-page/" },
  },
  { collection: "pages", slug: "fixture-rich-page", seo: { image: "/_emdash/api/media/file/fixture-post-11.png" } },
  { collection: "projects", slug: "fixture-project-03", seo: { title: "Panel title for project 03" } },
  { collection: "posts", slug: "fixture-post-10", seo: { noIndex: true } },
  { collection: "pages", slug: "fixture-h1-body", seo: { noIndex: true } },
  { collection: "projects", slug: "fixture-project-04", seo: { noIndex: true } },
  // A canonical naming another address leaves the entry out of the sitemap: another path on this site, and another host.
  { collection: "posts", slug: "fixture-post-08", seo: { canonical: "/writing/fixture-post-01/" } },
  { collection: "pages", slug: "fixture-contact-plain", seo: { canonical: "/contact/" } },
  { collection: "projects", slug: "fixture-project-02", seo: { canonical: "https://example.com/projects/fixture-project-02/" } },
];

type Query = {
  selectFrom(table: string): {
    select(columns: string[]): {
      where(column: string, op: string, value: string): { executeTakeFirst(): Promise<{ id: string; status: string; draft_revision_id: string | null } | undefined> };
    };
  };
};

export const POST: APIRoute = async () => {
  const db = await getDb();
  const query = db as unknown as Query;
  const written: { collection: string; slug: string; status: string; draftRevision: string | null }[] = [];
  for (const entry of ENTRIES) {
    const table = `ec_${entry.collection}`;
    const row = await query.selectFrom(table).select(["id", "status", "draft_revision_id"]).where("slug", "=", entry.slug).executeTakeFirst();
    if (!row) return new Response(`no such entry ${entry.collection}/${entry.slug}`, { status: 404 });
    const result = await handleContentUpdate(db, entry.collection, row.id, { seo: entry.seo });
    if (!result.success) return new Response(`update of ${entry.collection}/${entry.slug} failed: ${JSON.stringify(result.error)}`, { status: 500 });
    const after = await query.selectFrom(table).select(["id", "status", "draft_revision_id"]).where("slug", "=", entry.slug).executeTakeFirst();
    written.push({ collection: entry.collection, slug: entry.slug, status: after?.status ?? "", draftRevision: after?.draft_revision_id ?? null });
  }
  return Response.json({ written });
};
