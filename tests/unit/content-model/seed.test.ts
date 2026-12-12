// The seed (seed/seed.json) is the committed baseline of the content model (specs/053-emdash-install,
// data-model.md, FR-017 to FR-021). It holds the model only: no entries, terms or menu items. Rules
// are checked one field at a time against the constants `src/lib/content-model.ts` exports, so a pattern or limit
// that drifts from today's rules fails here. Layer: unit.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validateSeed } from "emdash/seed";
import { expectComparisonSection } from "./comparison-section.ts";
import { expectProjectStorySection } from "./project-story-section.ts";
import {
  CAREER_ITEM_MAX,
  CAREER_LONG_MAX,
  CAREER_SHORT_MAX,
  DRC_DEV,
  HTTPS,
  LINK_TARGET,
  MAX_DESCRIPTION,
  MAX_ITEMS,
  MAX_PATHS,
  MONTH,
  NOW_TOPIC_MAX,
  ONE_SENTENCE,
  PAGE_PATH,
  PAGE_RESERVED_SEGMENTS,
  PROBLEM_MAX,
  nowTopics,
  projectStatuses,
} from "../../../src/lib/content-model.ts";

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

interface Field {
  slug: string;
  type: string;
  label?: string;
  required?: boolean;
  unique?: boolean;
  defaultValue?: unknown;
  validation?: Record<string, unknown> & { subFields?: Field[] };
}
interface Collection {
  slug: string;
  supports?: string[];
  commentsEnabled?: boolean;
  editLocking?: boolean;
  urlPattern?: string;
  routable?: boolean;
  fields: Field[];
}
interface Seed {
  collections: Collection[];
  relations: { slug: string; parentCollection: string; childCollection: string; maxParentsPerChild?: number | null }[];
  taxonomies: { name: string; label: string; labelSingular?: string; collections: string[]; hierarchical: boolean; terms?: unknown[] }[];
  menus: { name: string; items: unknown[] }[];
  widgetAreas?: unknown[];
  [key: string]: unknown;
}

const seed = JSON.parse(readFileSync(root("seed/seed.json"), "utf-8")) as Seed;
const collection = (slug: string) => seed.collections.find((c) => c.slug === slug)!;
const field = (collectionSlug: string, slug: string) => collection(collectionSlug).fields.find((f) => f.slug === slug)!;

describe("seed/seed.json", () => {
  it("passes EmDash's own validator with no errors and no warnings", () => {
    const result = validateSeed(seed);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("holds the model only: no content, bylines, settings, redirects, taxonomy terms, menu items or widgets, and two sections, comparison and project-story", () => {
    for (const key of ["content", "bylines", "settings", "redirects"]) expect(seed, key).not.toHaveProperty(key);
    for (const area of (seed.widgetAreas ?? []) as { widgets?: unknown[] }[]) expect(area.widgets ?? []).toEqual([]);
    expectProjectStorySection(seed);
    expectComparisonSection(seed);
    expect((seed.sections as unknown[]).length).toBe(2);
    for (const taxonomy of seed.taxonomies) expect(taxonomy.terms ?? [], taxonomy.name).toEqual([]);
    for (const menu of seed.menus) expect(menu.items, menu.name).toEqual([]);
  });

  it("has the six collections, two relations, two taxonomies and three menus of data-model.md", () => {
    // The seed is EmDash's own export, which lists collections, relations, taxonomies and menus in slug or name order, so compare sorted.
    expect(seed.collections.map((c) => c.slug).sort()).toEqual(["posts", "pages", "projects", "career_steps", "reading_paths", "now"].sort());
    expect(seed.relations.map((r) => [r.slug, r.parentCollection, r.childCollection]).sort()).toEqual([
      ["career_posts", "career_steps", "posts"],
      ["project_replacement", "projects", "projects"],
    ]);
    expect(seed.relations.find((r) => r.slug === "project_replacement")!.maxParentsPerChild).toBe(1);
    expect(seed.taxonomies.map((t) => t.name).sort()).toEqual(["category", "tag"]);
    expect(seed.menus.map((m) => m.name).sort()).toEqual(["footer", "header", "home-buttons"]);
  });

  // Don's decision of 2026-12-02: EmDash's own Categories and Tags replace the custom topics and
  // themes. The seed takes over the two built-in definitions with their built-in shape, so the
  // model stays close to stock. Post topics go in Categories and project themes in Tags.
  it("uses EmDash's built-in Categories and Tags, each on posts and projects, and no custom taxonomy", () => {
    expect(seed.taxonomies.map((t) => [t.name, t.label, t.labelSingular, t.hierarchical, t.collections])).toEqual([
      ["category", "Categories", "Category", true, ["posts", "projects"]],
      ["tag", "Tags", "Tag", false, ["posts", "projects"]],
    ]);
    for (const name of ["topics", "themes"]) expect(seed.taxonomies.map((t) => t.name), name).not.toContain(name);
  });

  // FR-017 and FR-020: checked on every collection one by one, not through a default.
  for (const slug of ["posts", "pages", "projects", "career_steps", "reading_paths", "now"]) {
    it(`${slug}: comments off, no scheduling, no search, edit locking on`, () => {
      const c = collection(slug);
      // EmDash's export writes commentsEnabled only when it is true; the column default is 0, so absent means off.
      expect(c.commentsEnabled ?? false).toBe(false);
      expect(c.supports).toContain("no-scheduling");
      expect(c.supports).not.toContain("scheduling");
      expect(c.supports).not.toContain("search");
      expect(c.editLocking).not.toBe(false);
      expect(c.supports).toContain("drafts");
    });
  }

  it("routes posts and projects by their slug, pages by their path, and the rest not at all", () => {
    expect(collection("posts").urlPattern).toBe("/writing/{slug}/");
    expect(collection("projects").urlPattern).toBe("/projects/{slug}/");
    expect(collection("pages")).not.toHaveProperty("urlPattern");
    for (const slug of ["career_steps", "reading_paths", "now"]) expect(collection(slug).routable, slug).toBe(false);
  });

  it("renames the project status, which EmDash reserves", () => {
    expect(collection("projects").fields.map((f) => f.slug)).toContain("project_status");
    expect(collection("projects").fields.map((f) => f.slug)).not.toContain("status");
  });

  describe("page addresses (decision 3)", () => {
    const entries = (dir: string) => readdirSync(root(dir));
    const isSegment = (name: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
    // A page name under src/pages (minus .astro or .ts) and a directory under public/ can be the first
    // segment of a page address; a file in public/ with an extension is served at its exact name.
    const fromPages = entries("src/pages")
      .map((n) => n.replace(/\.(astro|ts|md|mdx)$/, ""))
      .filter(isSegment);
    const fromPublic = entries("public").filter((n) => statSync(root(`public/${n}`)).isDirectory() && isSegment(n));

    // Slice 9 (FR-015): the list is stated, not derived, because `pages` is EmDash's preview address and
    // has no route of its own; the route check below keeps it complete.
    it("reserves exactly writing, projects, interactive, api, files, 404, 500 and pages", () => {
      expect([...PAGE_RESERVED_SEGMENTS]).toEqual(["writing", "projects", "interactive", "api", "files", "404", "500", "pages"]);
    });

    it("reserves the first segment of every route under src/pages and directory under public, plus api", () => {
      for (const segment of [...fromPages, ...fromPublic, "api"]) expect(PAGE_RESERVED_SEGMENTS as readonly string[], segment).toContain(segment);
    });

    it("holds the rule of data-model.md section 1 as PAGE_PATH", () => {
      expect(PAGE_PATH.source).toBe(String.raw`^\/(?!(?:writing|projects|interactive|api|files|404|500|pages)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$`);
    });

    it("refuses every reserved segment, with and without a path below it", () => {
      for (const segment of PAGE_RESERVED_SEGMENTS) {
        expect(PAGE_PATH.test(`/${segment}/`), segment).toBe(false);
        expect(PAGE_PATH.test(`/${segment}/child/`), segment).toBe(false);
      }
    });

    it("accepts the home page and ordinary addresses and refuses the rest", () => {
      for (const ok of ["/", "/about/", "/privacy/tempo/", "/writing-about/", "/apis/"]) expect(PAGE_PATH.test(ok), ok).toBe(true);
      for (const bad of ["", "about", "/about", "/About/", "/_emdash/", "/_astro/", "//", "/a//b/", "/a b/", "/-a/", "/a-/"]) {
        expect(PAGE_PATH.test(bad), bad).toBe(false);
      }
    });

    it("writes the same pattern into the seed", () => {
      expect(field("pages", "path").validation!.pattern).toBe(PAGE_PATH.source);
      expect(field("pages", "path").unique).toBe(true);
      expect(field("pages", "path").required).toBe(true);
    });
  });

  describe("the shared patterns behave as today's rules do", () => {
    it("ONE_SENTENCE: one sentence ending . ? or !, a decimal passes, an abbreviation and a space does not", () => {
      for (const ok of ["Short sentence.", "Is it one?", "It is 1.5 times faster.", "Stop!"]) expect(ONE_SENTENCE.test(ok), ok).toBe(true);
      for (const bad of ["No end", "Two. Sentences.", "e.g. this one.", "", " ", "Ends with a comma,"]) expect(ONE_SENTENCE.test(bad), bad).toBe(false);
    });
    it("DRC_DEV and HTTPS and LINK_TARGET", () => {
      expect(DRC_DEV.test("https://drc.dev")).toBe(true);
      expect(DRC_DEV.test("https://app.drc.dev/x")).toBe(true);
      expect(DRC_DEV.test("https://drc.dev.evil.com")).toBe(false);
      expect(DRC_DEV.test("http://drc.dev")).toBe(false);
      expect(HTTPS.test("https://a.b")).toBe(true);
      expect(HTTPS.test("http://a.b")).toBe(false);
      for (const ok of ["/contact/", "https://example.com"]) expect(LINK_TARGET.test(ok), ok).toBe(true);
      for (const bad of ["//evil.com", "/\\evil.com", "http://x.com", "mailto:a@b.c"]) expect(LINK_TARGET.test(bad), bad).toBe(false);
    });
  });

  // FR-019: the field rules, each driven from the constant `src/lib/content-model.ts` exports.
  describe("field rules", () => {
    const pattern = (c: string, f: string) => field(c, f).validation!.pattern;
    const validation = (c: string, f: string) => field(c, f).validation!;

    it("posts", () => {
      expect(field("posts", "title")).toMatchObject({ type: "string", required: true });
      expect(validation("posts", "title").minLength).toBe(1);
      expect(field("posts", "summary")).toMatchObject({ type: "text", required: true });
      expect(field("posts", "date")).toMatchObject({ type: "datetime", required: true });
      expect(field("posts", "featured").defaultValue).toBe(false);
      expect(field("posts", "content").type).toBe("portableText");
    });

    it("pages", () => {
      expect(validation("pages", "template").options).toEqual(["default", "home", "about", "contact"]);
      expect(field("pages", "template").defaultValue).toBe("default");
      expect(collection("pages").fields.map((f) => f.slug)).toEqual([
        "title", "path", "template", "feature_image", "intro_photo", "intro_bio", "content", "content_after",
      ]);
      for (const f of collection("pages").fields) {
        expect(f.validation?.pattern, f.slug).not.toBe(LINK_TARGET.source);
      }
      for (const slug of ["content", "content_after"]) expect(field("pages", slug).type).toBe("portableText");
      for (const slug of ["intro_photo", "intro_bio"]) expect(field("pages", slug).required, slug).toBeFalsy();
    });

    it("projects: the problem label states the rule and the stored rule is unchanged", () => {
      expect(field("projects", "problem").label).toBe("Problem: one sentence, at most 140 characters, ending in . ? or !");
      expect(validation("projects", "problem")).toEqual({ maxLength: 140, pattern: ONE_SENTENCE.source });
    });

    it("projects", () => {
      expect(validation("projects", "problem").maxLength).toBe(PROBLEM_MAX);
      expect(pattern("projects", "problem")).toBe(ONE_SENTENCE.source);
      expect(validation("projects", "project_status").options).toEqual([...projectStatuses]);
      expect(pattern("projects", "demo_url")).toBe(DRC_DEV.source);
      for (const slug of ["stand_in_url", "source_url"]) expect(pattern("projects", slug), slug).toBe(HTTPS.source);
      expect(field("projects", "list_image")).toMatchObject({ type: "image", required: true });
      expect(field("projects", "replaced_by")).toMatchObject({ type: "reference" });
      expect(validation("projects", "replaced_by")).toMatchObject({ relation: "project_replacement", relationSide: "child" });
    });

    it("projects: the diagram is the one SVG-enabled field", () => {
      expect(validation("projects", "diagram").allowedMimeTypes).toEqual(["image/svg+xml", "image/png"]);
      const withMimeTypes = seed.collections.flatMap((c) =>
        c.fields.filter((f) => f.validation && "allowedMimeTypes" in f.validation).map((f) => `${c.slug}.${f.slug}`),
      );
      expect(withMimeTypes).toEqual(["projects.diagram"]);
    });

    it("career_steps", () => {
      for (const slug of ["role", "organization"]) expect(validation("career_steps", slug).maxLength, slug).toBe(CAREER_SHORT_MAX);
      for (const slug of ["scope"]) {
        expect(validation("career_steps", slug).maxLength, slug).toBe(CAREER_LONG_MAX);
      }
      expect(pattern("career_steps", "start")).toBe(MONTH.source);
      expect(pattern("career_steps", "end")).toBe(`^(present|${MONTH.source.slice(1, -1)})$`);
      expect(field("career_steps", "volunteer").defaultValue).toBe(false);
      expect(field("career_steps", "related_posts")).toMatchObject({ type: "reference" });
      expect(validation("career_steps", "related_posts").relation).toBe("career_posts");
      for (const slug of ["achievements", "leadership", "awards"]) expect(field("career_steps", slug).type, slug).toBe("repeater");
      const subs = (slug: string) => validation("career_steps", slug).subFields!.map((s) => [s.slug, s.type, !!s.required]);
      expect(subs("achievements")).toEqual([["item", "string", true]]);
      expect(subs("leadership")).toEqual([["item", "string", true]]);
      expect(subs("awards")).toEqual([
        ["name", "string", true],
        ["year", "integer", true],
        ["link", "url", false],
      ]);
      expect(CAREER_ITEM_MAX).toBe(200); // the 200 limit is lost in repeaters (lost rule 22)
    });

    it("the model has 49 fields, and none of the twelve removed fields is left on its collection", () => {
      const counts = Object.fromEntries(seed.collections.map((c) => [c.slug, c.fields.length]));
      expect(counts).toEqual({ career_steps: 10, now: 6, pages: 8, posts: 7, projects: 14, reading_paths: 4 });
      const left = (c: string, slugs: string[]) => slugs.filter((slug) => collection(c).fields.some((f) => f.slug === slug));
      expect(left("projects", ["description", "share_image", "list_image_description", "replaced_by_name", "replaced_by_url"])).toEqual([]);
      expect(left("pages", ["description", "share_image"])).toEqual([]);
      expect(left("career_steps", ["decision", "changed", "wish", "next_move"])).toEqual([]);
      expect(left("now", ["updated"])).toEqual([]);
      expect(field("posts", "updated").type).toBe("datetime");
    });

    it("reading_paths", () => {
      expect(validation("reading_paths", "description").maxLength).toBe(MAX_DESCRIPTION);
      const sentence = new RegExp(pattern("reading_paths", "description") as string);
      for (const ok of ["One sentence.", "It is 1.5 times faster."]) expect(sentence.test(ok), ok).toBe(true);
      for (const bad of ["No full stop", "Is it?", "Two. Sentences.", "e.g. this."]) expect(sentence.test(bad), bad).toBe(false);
      expect(validation("reading_paths", "position")).toMatchObject({ min: 1, max: MAX_PATHS });
      expect(field("reading_paths", "position").type).toBe("integer");
      expect(validation("reading_paths", "items")).toMatchObject({ minItems: 1, maxItems: MAX_ITEMS });
      expect(validation("reading_paths", "items").subFields!.map((s) => [s.slug, s.type, !!s.required])).toEqual([
        ["kind", "select", true],
        ["entry", "string", true],
      ]);
      expect(validation("reading_paths", "items").subFields![0]).toMatchObject({ options: ["post", "project"] });
    });

    it("now", () => {
      const names: Record<string, string> = {
        workingOn: "working_on",
        reading: "reading",
        mbaResearch: "mba_research",
        aiExperiments: "ai_experiments",
      };
      expect(nowTopics.map((t) => t.key)).toEqual(Object.keys(names));
      for (const topic of nowTopics) {
        const slug = names[topic.key]!;
        expect(field("now", slug).required, slug).toBe(true);
        expect(validation("now", slug).maxLength, slug).toBe(NOW_TOPIC_MAX);
        expect(validation("now", slug).pattern, slug).toBeUndefined();
      }
      expect(field("now", "open_to")).toMatchObject({ type: "text", required: true });
      expect(field("now", "open_to_link_label")).toMatchObject({ type: "string", required: true });
    });
  });
});
