// The fixture seed (seed/fixtures.json) is the committed twin of the fixture files under tests/fixtures/:
// a whole seed (the model plus fixture content) that the fixture site's build bundles and EmDash's
// setup call applies to a fresh local database (.specify/chores/fixture-seed-migration-tools/plan.md, W5).
// EmDash's validateSeed does not check content against the fields, so this file does. The seed is
// maintained by hand (docs/testing.md, "Changing the seed"): its generator is deleted and nothing pins it to
// any file, because each content slice deleted the file fixtures it replaced. Layer: unit.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateSeed } from "emdash/seed";
import { PROJECT_FILTER_THRESHOLD } from "../../../src/config/projects.ts";
import { expectComparisonSection } from "./comparison-section.ts";
import { expectProjectStorySection } from "./project-story-section.ts";
import { TODAY_TOPIC_TERMS } from "../../helpers/topic-terms.ts";

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

interface Field {
  slug: string;
  type: string;
  required?: boolean;
  validation?: { options?: string[]; relation?: string; relationSide?: string; subFields?: Field[] };
}
interface Entry {
  id: string;
  slug?: string;
  status?: string;
  data: Record<string, unknown>;
  taxonomies?: Record<string, string[]>;
}
interface Seed {
  collections: Array<{ slug: string; fields: Field[] }>;
  relations: Array<{ slug: string; parentCollection: string; childCollection: string }>;
  taxonomies: Array<{ name: string; collections: string[]; terms?: Array<{ slug: string; label: string; description?: string }> }>;
  content?: Record<string, Entry[]>;
  redirects?: Array<{ source: string; destination: string; type?: number }>;
  [key: string]: unknown;
}

// A missing seed reads as an empty one, so the first red run fails on assertions and not on a read.
const empty = { collections: [], relations: [], taxonomies: [], content: {} } as unknown as Seed;
const read = (path: string): Seed => (existsSync(root(path)) ? (JSON.parse(readFileSync(root(path), "utf-8")) as Seed) : empty);
const model = read("seed/seed.json");
const fixtures = read("seed/fixtures.json");
const content = fixtures.content ?? {};

// data-model.md section 5 (slice 9): every page the fixture seed holds.
const PAGE_SLUGS = [
  "home", "about", "contact", "work-with-me", "privacy-policy", "terms-of-use", "technology",
  "fixture-home-text", "contact-form", "built-in-blocks", "fixture-app", "fixture-draft-page", "fixture-no-alt-page",
  "fixture-h1-body", "fixture-about-short", "fixture-contact-plain", "fixture-missing-picture", "fixture-rich-page",
  "fixture-empty-default", "fixture-empty-home", "fixture-empty-about", "fixture-empty-contact",
].sort();
// [slug, field] of every picture that names a media record that is not in the library.
const ABSENT_PICTURES = [
  ["fixture-missing-picture", "feature_image"],
  ["fixture-empty", "feature_image"],
  ["fixture-empty", "list_image"], ["fixture-empty", "diagram"],
  ...["default", "home", "about", "contact"].flatMap((template) => ["feature_image", "intro_photo"].map((name) => [`fixture-empty-${template}`, name])),
] as Array<[string, string]>;
const COLLECTIONS = ["posts", "pages", "projects", "career_steps", "reading_paths", "now"];
const field = (collection: string, slug: string) => fixtures.collections.find((c) => c.slug === collection)?.fields.find((f) => f.slug === slug);
const mediaUrls = (value: unknown): string[] => {
  const found: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string" && node.startsWith("/fixture-media/")) found.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") Object.values(node).forEach(walk);
  };
  walk(value);
  return found;
};

describe("seed/fixtures.json", () => {
  it("passes EmDash's own validator with no errors and no warnings", () => {
    const result = validateSeed(fixtures);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("holds the content model of seed/seed.json unchanged, so the model has one source", () => {
    // The fixture seed fills the menus (data-model.md section 5); the model's menus stay empty, so compare names and labels.
    const withoutTerms = (seed: Seed) => ({ ...seed, settings: undefined, widgetAreas: undefined, content: undefined, redirects: undefined, menus: (seed.menus as Array<{ name: string; label: string }>).map((m) => ({ name: m.name, label: m.label })), taxonomies: seed.taxonomies.map((t) => ({ ...t, terms: undefined })) });
    expect(fixtures.collections.length).toBeGreaterThan(0);
    expect(withoutTerms(fixtures)).toEqual(withoutTerms(model));
  });

  it("holds site settings that differ from the code values, and the model seed holds none (FR-011)", () => {
    const settings = (fixtures as unknown as { settings?: { title?: string; tagline?: string; social?: { github?: string; linkedin?: string } } }).settings;
    expect(settings?.title).toBeTruthy();
    expect(settings?.title).not.toBe("Don Coleman");
    expect(settings?.tagline).toBeTruthy();
    expect(settings?.tagline).not.toBe("Writing, projects and consulting from Don Coleman.");
    expect(settings?.social?.github).toBeTruthy();
    expect(settings?.social?.github).not.toMatch(/drcdev/);
    expect(settings?.social?.linkedin).toBeTruthy();
    expect(settings?.social?.linkedin).not.toMatch(/drcdev/);
    expect(model).not.toHaveProperty("settings");
  });

  it("holds the footer-note widget area with text that differs from code, covering bold (spec 067, FR-013)", () => {
    const areas = (fixtures as unknown as { widgetAreas?: Array<{ name: string; widgets: Array<{ type: string; content?: Array<{ _type: string; children?: Array<{ text: string; marks: string[] }> }> }> }> }).widgetAreas ?? [];
    const area = areas.find((a) => a.name === "footer-note");
    expect(area?.widgets).toHaveLength(1);
    expect(area?.widgets[0]?.type).toBe("content");
    const spans = (area?.widgets[0]?.content ?? []).flatMap((block) => block.children ?? []);
    expect(spans.map((span) => span.text).join("")).toBeTruthy();
    expect(spans.some((span) => span.marks.includes("strong"))).toBe(true);
    expect(spans.some((span) => span.marks.includes("em"))).toBe(false);
    expect(model).not.toHaveProperty("widgetAreas.0");
  });

  it("holds the views-note widget area with an h2 block then one normal paragraph and no link (spec 067, FR-013)", () => {
    type Block = { style: string; markDefs: unknown[]; children: Array<{ text: string }> };
    const areas = (fixtures as unknown as { widgetAreas?: Array<{ name: string; widgets: Array<{ type: string; content?: Block[] }> }> }).widgetAreas ?? [];
    const area = areas.find((a) => a.name === "views-note");
    expect(area?.widgets).toHaveLength(1);
    expect(area?.widgets[0]?.type).toBe("content");
    const blocks = area?.widgets[0]?.content ?? [];
    expect(blocks.map((block) => block.style)).toEqual(["h2", "normal"]);
    expect(blocks.flatMap((block) => block.markDefs)).toHaveLength(0);
    expect(blocks[1]?.children.map((span) => span.text).join("")).toBeTruthy();
  });

  it("holds the recent-writing-intro widget area: bold, a safe link, an unsafe link and a list item (spec 067, FR-013)", () => {
    type Block = { style: string; listItem?: string; markDefs: Array<{ _key: string; href: string }>; children: Array<{ text: string; marks: string[] }> };
    const areas = (fixtures as unknown as { widgetAreas?: Array<{ name: string; widgets: Array<{ type: string; content?: Block[] }> }> }).widgetAreas ?? [];
    const area = areas.find((a) => a.name === "recent-writing-intro");
    expect(area?.widgets).toHaveLength(1);
    expect(area?.widgets[0]?.type).toBe("content");
    const blocks = area?.widgets[0]?.content ?? [];
    const first = blocks[0];
    expect(first?.style).toBe("normal");
    expect(first?.children.some((span) => span.marks.includes("strong"))).toBe(true);
    const hrefs = first?.markDefs.map((def) => def.href) ?? [];
    expect(hrefs).toContain("/writing/drift/");
    expect(hrefs.some((href) => href.startsWith("javascript:"))).toBe(true);
    expect(blocks.some((block) => block.listItem !== undefined)).toBe(true);
  });

  it("holds at least one entry in each of the six collections, and no other collection", () => {
    expect(Object.keys(content).sort()).toEqual([...COLLECTIONS].sort());
    for (const name of COLLECTIONS) expect(content[name]?.length, name).toBeGreaterThan(0);
  });

  it("holds the fixture posts, projects, pages, career steps, reading paths and Now entry", () => {
    const slugs = (name: string) => (content[name] ?? []).map((entry) => entry.slug);
    expect(slugs("posts")).toEqual(expect.arrayContaining(["text-only", "long-title", "every-part", "built-in-blocks"]));
    expect(slugs("posts")).toEqual(expect.arrayContaining(["fixture-draft", "fixture-both-series", "fixture-no-alt", "all"]));
    expect(content.posts).toHaveLength(22);
    expect(slugs("posts").filter((slug) => slug?.startsWith("fixture-post-"))).toHaveLength(13);
    expect(content.projects).toHaveLength(12);
    expect(slugs("pages").sort()).toEqual(PAGE_SLUGS);
    expect(content.career_steps).toHaveLength(6);
    expect(content.reading_paths).toHaveLength(7);
    expect(content.now).toHaveLength(3);
  });

  it("holds one entry per collection, and one page per template, with every optional field empty and every reference dangling", () => {
    const empties: Array<[string, string, string?]> = [
      ["posts", "fixture-empty"], // a post has no reference field
      ["projects", "fixture-empty", "$ref:projects:draft"],
      ["pages", "fixture-empty-default"], ["pages", "fixture-empty-home"], ["pages", "fixture-empty-about"], ["pages", "fixture-empty-contact"],
      ["career_steps", "00-empty-step", "$ref:posts:fixture-draft"],
      ["reading_paths", "fixture-path-empty"],
    ];
    const seeded = new Set(Object.values(content).flat().map((entry) => entry.slug));
    for (const [name, slug, draft] of empties) {
      const entry = (content[name] ?? []).find((e) => e.slug === slug);
      const where = `${name}/${slug}`;
      expect(entry, where).toBeDefined();
      expect(entry!.status, where).toBe("published");
      expect(entry!.taxonomies, where).toBeUndefined();
      const fields = fixtures.collections.find((c) => c.slug === name)!.fields;
      for (const [key, value] of Object.entries(entry!.data)) {
        const f = fields.find((x) => x.slug === key)!;
        // The reading path's items are the point of that entry: each names an entry that is not seeded (checked below).
        if (f.required || (name === "reading_paths" && key === "items")) continue;
        // Optional and set: only a reference naming the draft or a picture naming a record that is not in the library.
        if (f.type === "image") expect(value, `${where} ${key}`).toMatchObject({ provider: "local", id: expect.stringMatching(/^fixture-absent-/) });
        else if (f.type === "reference") expect(value, `${where} ${key}`).toEqual(f.validation?.relationSide === "child" || name === "projects" ? draft : [draft]);
        else expect.unreachable(`${where} ${key} is optional and not a reference or a picture`);
      }
      if (name === "pages") for (const key of ["feature_image", "intro_photo"]) expect(entry!.data[key], `${where} ${key}`).toBeDefined();
      if (draft) expect(Object.values(entry!.data).flat().filter((v) => typeof v === "string" && v.startsWith("$ref:")), where).toEqual([draft]);
    }
    // fixture-path-empty sets only required fields, and each item names an entry that is not seeded.
    const path = (content.reading_paths ?? []).find((e) => e.slug === "fixture-path-empty")!;
    for (const item of path.data.items as Array<{ entry: string }>) expect(seeded.has(item.entry), item.entry).toBe(false);
  });

  it("has unique ids and slugs, and every entry's data names fields of its collection and sets every required one", () => {
    for (const [name, entries] of Object.entries(content)) {
      const fields = fixtures.collections.find((c) => c.slug === name)?.fields ?? [];
      expect(new Set(entries.map((e) => e.id)).size, `${name} ids`).toBe(entries.length);
      expect(new Set(entries.map((e) => e.slug)).size, `${name} slugs`).toBe(entries.length);
      for (const entry of entries) {
        for (const key of Object.keys(entry.data)) expect(fields.map((f) => f.slug), `${name}/${entry.slug}`).toContain(key);
        for (const f of fields.filter((f) => f.required)) {
          const value = entry.data[f.slug];
          expect(value, `${name}/${entry.slug} ${f.slug}`).toBeDefined();
          expect(value, `${name}/${entry.slug} ${f.slug}`).not.toBe("");
        }
      }
    }
  });

  it("gives every field a value of its type", () => {
    for (const [name, entries] of Object.entries(content)) {
      for (const entry of entries) {
        for (const [key, value] of Object.entries(entry.data)) {
          const f = field(name, key)!;
          const where = `${name}/${entry.slug} ${key}`;
          switch (f.type) {
            case "string": case "text": case "url":
              expect(typeof value, where).toBe("string");
              break;
            case "datetime":
              expect(Number.isNaN(Date.parse(String(value))), where).toBe(false);
              break;
            case "integer":
              expect(Number.isInteger(value), where).toBe(true);
              break;
            case "boolean":
              expect(typeof value, where).toBe("boolean");
              break;
            case "select":
              expect(f.validation?.options, where).toContain(value);
              break;
            case "portableText":
              expect(Array.isArray(value), where).toBe(true);
              break;
            case "repeater":
              expect(Array.isArray(value), where).toBe(true);
              break;
            case "image":
              // The pictures naming a media record that is not in the library (data-model.md section 5): the one
              // missing-picture page and the empty entries. Any other local picture fails.
              if (ABSENT_PICTURES.some(([slug, name]) => entry.slug === slug && key === name)) {
                expect(value, where).toMatchObject({ provider: "local", id: expect.stringMatching(/^fixture-absent-/) });
              } else {
                expect(value, where).toMatchObject({ provider: "external", src: expect.stringMatching(/^\/fixture-media\//) });
              }
              break;
            case "reference":
              expect(typeof value === "string" || Array.isArray(value), where).toBe(true);
              break;
            default:
              expect.unreachable(`${where}: unchecked field type ${f.type}`);
          }
        }
      }
    }
  });

  it("uses only category and tag terms, each one defined, on collections that take the taxonomy", () => {
    const defined = new Map(fixtures.taxonomies.map((t) => [t.name, new Set((t.terms ?? []).map((term) => term.slug))]));
    for (const taxonomy of fixtures.taxonomies) {
      expect(["category", "tag"], taxonomy.name).toContain(taxonomy.name);
      for (const term of taxonomy.terms ?? []) expect(term.label, `${taxonomy.name}/${term.slug}`).not.toBe("");
    }
    expect(defined.get("category")?.size).toBeGreaterThan(0);
    expect(defined.get("tag")?.size).toBeGreaterThan(0);
    for (const [name, entries] of Object.entries(content)) {
      for (const entry of entries) {
        for (const [taxonomy, slugs] of Object.entries(entry.taxonomies ?? {})) {
          expect(fixtures.taxonomies.find((t) => t.name === taxonomy)?.collections, `${name}/${entry.slug}`).toContain(name);
          for (const slug of slugs) expect(defined.get(taxonomy)?.has(slug), `${name}/${entry.slug} ${taxonomy} ${slug}`).toBe(true);
        }
      }
    }
  });

  it("names a seeded entry of the right collection in every relation, and seeds the target first", () => {
    const order = Object.keys(content);
    for (const [name, entries] of Object.entries(content)) {
      for (const entry of entries) {
        for (const [key, value] of Object.entries(entry.data)) {
          const relation = field(name, key)?.validation?.relation;
          if (!relation) continue;
          const def = fixtures.relations.find((r) => r.slug === relation)!;
          const target = field(name, key)?.validation?.relationSide === "child" ? def.parentCollection : def.childCollection;
          for (const ref of [value].flat() as string[]) {
            expect(ref, `${name}/${entry.slug} ${key}`).toMatch(/^\$ref:/);
            const targetEntries = content[target!] ?? [];
            const index = targetEntries.findIndex((e) => e.id === ref.slice(5));
            expect(index, `${name}/${entry.slug} ${key} ${ref}`).toBeGreaterThanOrEqual(0);
            // EmDash resolves a $ref only to an entry applied earlier in the file.
            if (target === name) expect(index, `${ref} comes before ${entry.id}`).toBeLessThan(entries.indexOf(entry));
            else expect(order.indexOf(target!), `${target} before ${name}`).toBeLessThan(order.indexOf(name));
          }
        }
      }
    }
  });

  it("names a seeded post or project, a renamed one, or the one deliberately missing post in every reading path item", () => {
    const posts = new Set((content.posts ?? []).map((e) => e.slug));
    const projects = new Set((content.projects ?? []).map((e) => e.slug));
    for (const path of content.reading_paths ?? []) {
      const items = path.data.items as Array<{ kind: string; entry: string }>;
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        // A renamed post or project is named by its old slug; the redirect resolves it (data-model.md section 7).
        const renamed = (fixtures.redirects ?? []).some((r) => r.source === `/${item.kind === "post" ? "writing" : "projects"}/${item.entry}/`);
        const missing = item.entry.includes("missing");
        expect((item.kind === "post" ? posts : projects).has(item.entry) || renamed || missing, `${path.slug} ${item.entry}`).toBe(true);
      }
    }
  });

  it("publishes every entry except the six drafts (a post, a project, a page, a Now entry, a reading path and a career step)", () => {
    const entries = Object.entries(content).flatMap(([name, list]) => list.map((entry) => ({ name, entry })));
    expect(entries.length).toBeGreaterThan(0);
    for (const { entry } of entries) expect(["published", "draft"]).toContain(entry.status);
    const drafts = entries.filter(({ entry }) => entry.status === "draft").map(({ name }) => name).sort();
    expect(drafts).toEqual(["career_steps", "now", "pages", "posts", "projects", "reading_paths"]);
  });

  // data-model.md 5a: what the post tests need that the seed lacked (FR-003b, FR-012, FR-013, FR-031).
  describe("post and redirect additions (data-model.md 5a)", () => {
    const post = (slug: string) => (content.posts ?? []).find((entry) => entry.slug === slug);
    const redirects = (fixtures.redirects ?? []) as Array<{ source: string; destination: string; type?: number }>;

    it("holds a draft post with one category", () => {
      expect(post("fixture-draft")?.status).toBe("draft");
      expect(post("fixture-draft")?.taxonomies?.category).toHaveLength(1);
      expect((content.posts ?? []).filter((entry) => entry.status === "draft").map((entry) => entry.slug)).toEqual(["fixture-draft"]);
    });

    it("holds a post with both series categories, and defines both terms", () => {
      expect(post("fixture-both-series")?.taxonomies?.category).toEqual(expect.arrayContaining(["drift", "convergence"]));
      const terms = fixtures.taxonomies.find((t) => t.name === "category")?.terms?.map((t) => t.slug);
      expect(terms).toEqual(expect.arrayContaining(["drift", "convergence"]));
    });

    it("holds the topic terms the wording tests rely on", () => {
      const terms = fixtures.taxonomies.find((t) => t.name === "category")?.terms ?? [];
      const term = (slug: string) => terms.find((t) => t.slug === slug);
      const today = (slug: string) => TODAY_TOPIC_TERMS.find((t) => t.slug === slug);
      for (const slug of ["agentic-ai", "drift"]) {
        expect({ label: term(slug)?.label, description: term(slug)?.description }, slug).toEqual({ label: today(slug)?.label, description: today(slug)?.description });
      }
      for (const slug of ["technology-teams", "fixture-cards"]) {
        expect(term(slug), slug).toBeDefined();
        expect((term(slug)?.description ?? "").trim(), slug).toBe("");
      }
      expect(term("healthcare-leadership")).toBeUndefined();
      const used = (content.posts ?? []).flatMap((entry) => entry.taxonomies?.category ?? []);
      expect(used).not.toContain("healthcare-leadership");
      expect(term("convergence")).toBeDefined();
    });

    it("holds a published post whose feature picture has no alt text", () => {
      const image = post("fixture-no-alt")?.data.feature_image as { src?: string; alt?: string } | undefined;
      expect(post("fixture-no-alt")?.status).toBe("published");
      expect(image?.src).toMatch(/^\/fixture-media\//);
      expect(image?.alt ?? "").toBe("");
    });

    it("holds a published post with the reserved slug all", () => {
      expect(post("all")?.status).toBe("published");
    });

    // EmDash's database refuses a redirect that closes a loop (trigger `emdash_redirect_loop_insert`), so the
    // seed cannot hold one; the longer-than-3-hops chain below is what the resolver leaves out (FR-003b).
    it("holds the rename redirect and a four-hop chain that the resolver leaves out", () => {
      const by = Object.fromEntries(redirects.map((r) => [r.source, r.destination]));
      expect(by["/writing/fixture-old-address/"]).toBe("/writing/text-only/");
      expect(by["/writing/fixture-loop-a/"]).toBe("/writing/fixture-loop-b/");
      expect(by["/writing/fixture-loop-b/"]).toBe("/writing/fixture-loop-c/");
      expect(by["/writing/fixture-loop-c/"]).toBe("/writing/fixture-loop-d/");
      expect(by["/writing/fixture-loop-d/"]).toBe("/writing/text-only/");
      expect(redirects.every((r) => (r.type ?? 301) === 301)).toBe(true);
    });

    it("holds a code line wider than 320 px (about 40 characters) in the built-in-blocks post", () => {
      const blocks = (post("built-in-blocks")?.data.content ?? []) as Array<{ _type: string; code?: string }>;
      const longest = Math.max(0, ...blocks.filter((b) => b._type === "code").flatMap((b) => (b.code ?? "").split("\n").map((l) => l.length)));
      expect(longest).toBeGreaterThan(40);
    });
  });


  // data-model.md sections 3, 4 and 7: what the project story tests need (slice 10, FR-028).
  describe("project additions (data-model.md sections 3, 4 and 7)", () => {
    const project = (slug: string) => (content.projects ?? []).find((entry) => entry.slug === slug);
    const blocksOf = (slug: string) => (project(slug)?.data.content ?? []) as Array<Record<string, unknown>>;
    const redirects = (fixtures.redirects ?? []) as Array<{ source: string; destination: string; type?: number }>;
    const headingText = (block: Record<string, unknown>) => ((block.children as Array<{ text?: string }>) ?? []).map((c) => c.text ?? "").join("");
    /** The images of a body with the heading (h2) each one sits under. */
    const imagesByPart = (slug: string) => {
      let part = "";
      const found: Array<{ part: string; block: Record<string, unknown> }> = [];
      for (const block of blocksOf(slug)) {
        if (block._type === "block" && block.style === "h2") part = headingText(block);
        if (block._type === "image") found.push({ part, block });
      }
      return found;
    };

    it("has eleven published projects and one draft", () => {
      const projects = content.projects ?? [];
      expect(projects.filter((entry) => entry.status !== "draft").map((entry) => entry.slug).sort()).toEqual(
        ["every-part", "every-setting", "fixture-empty", "fixture-project-01", "fixture-project-02", "fixture-project-03", "fixture-project-04", "minimal", "retired", "retired-named", "retired-to-draft"],
      );
      expect(projects.filter((entry) => entry.status === "draft").map((entry) => entry.slug)).toEqual(["draft"]);
    });

    it("publishes more projects than PROJECT_FILTER_THRESHOLD, so the fixture index shows the filter with the shipped threshold", () => {
      const published = (content.projects ?? []).filter((entry) => entry.status !== "draft");
      expect(published.length).toBeGreaterThan(PROJECT_FILTER_THRESHOLD);
    });

    it("states the problem rule in the label and keeps the stored rule", () => {
      const problem = fixtures.collections.find((c) => c.slug === "projects")!.fields.find((f) => f.slug === "problem") as unknown as { label: string; validation: { maxLength: number } };
      expect(problem.label).toBe("Problem: one sentence, at most 140 characters, ending in . ? or !");
      expect(problem.validation.maxLength).toBe(140);
    });

    it("holds the project-story and comparison sections, the same as the seed", () => {
      expectProjectStorySection(fixtures);
      expectComparisonSection(fixtures);
      expect((fixtures as unknown as { sections: unknown }).sections).toEqual((model as { sections?: unknown }).sections);
    });

    it("every-part: an alt-text picture with no caption after Problem, and a captioned SVG diagram in Build, both sized", () => {
      const images = imagesByPart("every-part");
      const picture = images.find((i) => i.part === "Problem")?.block as { alt?: string; caption?: string; width?: number; height?: number } | undefined;
      expect(picture?.alt).toEqual(expect.any(String));
      expect(picture?.alt).not.toBe("");
      expect(picture?.caption ?? "").toBe("");
      expect(picture?.width).toBeGreaterThan(0);
      expect(picture?.height).toBeGreaterThan(0);
      const diagram = images.find((i) => i.part === "Build")?.block as { alt?: string; caption?: string; width?: number; height?: number; asset?: { url?: string } } | undefined;
      expect(diagram?.asset?.url).toBe("/fixture-media/projects/every-part/diagram.svg");
      expect(diagram?.caption).toEqual(expect.any(String));
      expect(diagram?.caption).not.toBe("");
      expect(diagram?.width).toBeGreaterThan(0);
      expect(diagram?.height).toBeGreaterThan(0);
    });

    it("every-setting: a stand-in address beside the demo, and one body picture with empty alt text", () => {
      expect(project("every-setting")?.data.demo_url).toEqual(expect.any(String));
      expect(project("every-setting")?.data.stand_in_url).toEqual(expect.any(String));
      const images = imagesByPart("every-setting");
      expect(images).toHaveLength(1);
      expect(images[0]!.block.alt ?? "").toBe("");
    });

    it("minimal: not retired and names no replacement", () => {
      expect(project("minimal")?.data.project_status).not.toBe("retired");
      expect(project("minimal")?.data.replaced_by).toBeUndefined();
    });

    it("retired-named: retired, replaced by a published project with a title over 60 characters, and no tags", () => {
      const entry = project("retired-named");
      expect(entry?.data.project_status).toBe("retired");
      const slug = String(entry?.data.replaced_by).replace("$ref:projects:", "");
      expect(project(slug)?.status).toBe("published");
      expect(String(project(slug)?.data.title).length).toBeGreaterThan(60);
      expect(Object.values(entry?.taxonomies ?? {}).flat()).toEqual([]);
    });

    it("retired-to-draft: retired, its picked replacement is the draft project", () => {
      expect(project("retired-to-draft")?.data.project_status).toBe("retired");
      expect(project("retired-to-draft")?.data.replaced_by).toBe("$ref:projects:draft");
    });

    it("forwards the renamed project and names it in the second reading path", () => {
      expect(redirects.find((r) => r.source === "/projects/fixture-old-project/")).toMatchObject({ destination: "/projects/minimal/", type: 301 });
      const two = (content.reading_paths ?? []).find((entry) => entry.slug === "fixture-path-two");
      expect(JSON.stringify(two?.data.items)).toContain("fixture-old-project");
    });
  });

  it("points every image at a file the fixture site serves itself, never at $media", () => {
    const urls = mediaUrls(content);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(existsSync(root(`tests/fixtures/seed/media/${url.slice("/fixture-media/".length)}`)), url).toBe(true);
    expect(JSON.stringify(content)).not.toContain("$media");
  });

  it("holds one post with exactly one code block with a file name, one table and one captioned image", () => {
    const post = (content.posts ?? []).find((entry) => entry.slug === "built-in-blocks");
    const blocks = (post?.data.content ?? []) as Array<Record<string, unknown>>;
    expect(blocks.filter((b) => b._type === "code" && typeof b.filename === "string" && b.filename !== "")).toHaveLength(1);
    expect(blocks.filter((b) => b._type === "code")).toHaveLength(1);
    expect(blocks.filter((b) => b._type === "table")).toHaveLength(1);
    const images = blocks.filter((b) => b._type === "image");
    expect(images).toHaveLength(1);
    expect(images[0]!.caption).toEqual(expect.any(String));
    expect(images[0]!.caption).not.toBe("");
    expect((images[0]!.asset as { url: string }).url).toMatch(/^\/fixture-media\//);
  });
});

// data-model.md section 6 (slice 11, FR-026, R11): what the seeded specs need to prove the Now, Start here and
// career timeline cases with fixed values.
describe("seed/fixtures.json Now, reading path and career additions (data-model.md section 6)", () => {
  const entries = (name: string) => content[name] ?? [];
  const bySlug = (name: string, slug: string) => entries(name).find((entry) => entry.slug === slug);
  const items = (slug: string) => ((bySlug("reading_paths", slug)?.data.items ?? []) as Array<{ kind: string; entry: string }>).map((item) => `${item.kind}:${item.entry}`);

  it("holds three Now entries: the shown one, an older published one and a newer draft", () => {
    expect(entries("now").map((e) => e.slug).sort()).toEqual(["now", "now-draft", "now-older"]);
    expect(bySlug("now", "now")?.status).toBe("published");
    expect(bySlug("now", "now-older")?.status).toBe("published");
    expect(bySlug("now", "now-draft")?.status).toBe("draft");
    // The entries carry no date of their own: their times are written by the fixture-only /now-times/ route after seeding.
    for (const slug of ["now", "now-older", "now-draft"]) expect(bySlug("now", slug)?.data, slug).not.toHaveProperty("updated");
    // The older and the draft entries read differently from the shown one, so a wrong pick is visible.
    const topics = ["working_on", "reading", "mba_research", "ai_experiments"];
    const shown = topics.map((t) => bySlug("now", "now")?.data[t]);
    for (const slug of ["now-older", "now-draft"]) expect(topics.map((t) => bySlug("now", slug)?.data[t]), slug).not.toEqual(shown);
  });

  it("holds seven reading paths: five published at positions 1 to 4, a path with nothing left and a draft", () => {
    expect(entries("reading_paths").map((e) => e.slug).sort()).toEqual([
      "fixture-path-draft",
      "fixture-path-empty",
      "fixture-path-five",
      "fixture-path-four",
      "fixture-path-one",
      "fixture-path-three",
      "fixture-path-two",
    ]);
    const position = (slug: string) => bySlug("reading_paths", slug)?.data.position;
    expect(["one", "two", "three", "four", "five"].map((n) => position(`fixture-path-${n}`))).toEqual([1, 2, 2, 3, 4]);
    expect(position("fixture-path-empty")).toBe(1);
    expect(bySlug("reading_paths", "fixture-path-draft")?.status).toBe("draft");
    for (const slug of ["one", "two", "three", "four", "five", "empty"]) expect(bySlug("reading_paths", `fixture-path-${slug}`)?.status, slug).toBe("published");
  });

  it("gives path one a renamed post, a missing post and a repeat (HS2 to HS4)", () => {
    expect(items("fixture-path-one")).toEqual([
      "post:fixture-post-02",
      "post:fixture-old-address",
      "post:fixture-missing-post",
      "post:every-part",
      "post:fixture-post-02",
    ]);
  });

  it("keeps path two as it was (a project rename and a draft project) and ends it with a draft post (SC-008)", () => {
    expect(items("fixture-path-two")).toEqual(["post:fixture-post-03", "project:fixture-old-project", "project:draft", "post:long-title", "post:fixture-draft"]);
    expect(bySlug("posts", "fixture-draft")?.status).toBe("draft");
  });

  it("has a path whose every item is left out, and paths three to five that need the position and title order and the cut", () => {
    for (const entry of items("fixture-path-empty")) {
      const slug = entry.split(":")[1]!;
      const known = [...entries("posts"), ...entries("projects")].some((e) => e.slug === slug && e.status === "published");
      expect(known, entry).toBe(false);
    }
    expect(items("fixture-path-empty").length).toBeGreaterThan(0);
    // Paths two and three share position 2, so their order is decided by title; the titles must differ.
    const titles = ["three", "two"].map((n) => bySlug("reading_paths", `fixture-path-${n}`)?.data.title as string);
    expect(new Set(titles).size).toBe(2);
  });

  it("holds six career steps: five published and a draft", () => {
    expect(entries("career_steps").map((e) => e.slug).sort()).toEqual(["00-empty-step", "01-first-role", "02-second-role", "03-current-role", "04-newest-not-present", "05-draft-step"]);
    expect(entries("career_steps").filter((e) => e.status === "draft").map((e) => e.slug)).toEqual(["05-draft-step"]);
    expect(String(bySlug("career_steps", "05-draft-step")?.data.start)).toBe("2025-01");
  });

  it("makes the newest published step a finished role (HC2)", () => {
    const newest = bySlug("career_steps", "04-newest-not-present");
    expect(newest?.data).toMatchObject({ start: "2024-02", end: "2025-11" });
    const published = entries("career_steps").filter((e) => e.status === "published").map((e) => String(e.data.start)).sort();
    expect(published[published.length - 1]).toBe("2024-02");
  });

  it("gives step two a draft related post, a repeated post and an http award link (HC3, HC4)", () => {
    const step = bySlug("career_steps", "02-second-role");
    const related = (step?.data.related_posts ?? []) as string[];
    expect(related).toContain("$ref:posts:fixture-draft");
    expect(related.filter((ref) => ref === "$ref:posts:every-part").length).toBe(2);
    const awards = (step?.data.awards ?? []) as Array<{ link?: string }>;
    expect(awards.some((award) => award.link?.startsWith("http://"))).toBe(true);
    expect(awards.some((award) => award.link?.startsWith("https://"))).toBe(true);
  });

  it("defines a category term that no published post uses, so a listing for it is empty (R11)", () => {
    const used = new Set((content.posts ?? []).filter((post) => post.status !== "draft").flatMap((post) => Object.entries(post.taxonomies ?? {}).flatMap(([name, terms]) => terms.map((term) => `${name}:${term}`))));
    const unused = fixtures.taxonomies.flatMap((taxonomy) => (taxonomy.terms ?? []).map((term) => `${taxonomy.name}:${term.slug}`)).filter((term) => !used.has(term));
    expect(unused.filter((term) => term.startsWith("category:"))).not.toEqual([]);
  });
});

describe("seed/fixtures.json pages and menus (data-model.md section 5, FR-015, FR-024)", () => {
  const PAGE_PATH_RULE = String.raw`^\/(?!(?:writing|projects|interactive|api|files|404|500|pages)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$`;
  const pages = content.pages ?? [];
  const page = (slug: string) => pages.find((entry) => entry.slug === slug);
  const data = (slug: string) => page(slug)?.data ?? {};
  const textOf = (blocks: unknown) =>
    ((blocks as Array<{ children?: Array<{ text?: string }> }>) ?? []).map((b) => (b.children ?? []).map((c) => c.text ?? "").join("")).join("\n");
  type Item = { type: string; ref?: string; url?: string; label?: string; children?: Item[] };
  const menu = (name: string) => ((fixtures.menus as Array<{ name: string; items: Item[] }>) ?? []).find((m) => m.name === name);

  it("holds the same path rule as the model", () => {
    expect(field("pages", "path")?.validation).toMatchObject({ pattern: PAGE_PATH_RULE });
  });

  it("holds the published pages at their addresses and the draft one as a draft", () => {
    const addresses: Record<string, string> = {
      home: "/", about: "/about/", contact: "/contact/", "work-with-me": "/work-with-me/", "privacy-policy": "/privacy-policy/",
      "terms-of-use": "/terms-of-use/", technology: "/technology/", "fixture-home-text": "/fixture-home-text/",
      "built-in-blocks": "/built-in-blocks/", "fixture-app": "/privacy/fixture-app/", "fixture-draft-page": "/fixture-draft-page/",
      "fixture-about-short": "/fixture-about-short/", "fixture-contact-plain": "/fixture-contact-plain/", "fixture-missing-picture": "/fixture-missing-picture/",
    };
    for (const [slug, path] of Object.entries(addresses)) expect(data(slug).path, slug).toBe(path);
    for (const entry of pages) expect(entry.status, entry.slug).toBe(entry.slug === "fixture-draft-page" ? "draft" : "published");
    expect(new Set(pages.map((e) => e.data.path)).size).toBe(pages.length);
  });

  it("holds the home page with a photo, a bio and an empty body, and a second home page with a body", () => {
    expect(data("home").template).toBe("home");
    for (const key of ["intro_photo", "intro_bio"]) expect(data("home")[key], key).toBeTruthy();
    expect(textOf(data("home").content).trim()).toBe("");
    const second = data("fixture-home-text");
    expect(second.template).toBe("home");
    expect(textOf(second.content).trim()).not.toBe("");
  });

  it("holds the contact pages: `contact` with a two-paragraph body, `contact-form` with body text, and one with none", () => {
    expect(data("contact").template).toBe("contact");
    expect((data("contact").content as unknown[]).length).toBe(2);
    expect(textOf(data("contact").content)).toContain("Fixture note on the contact page.");
    expect(data("contact-form").template).toBe("contact");
    expect(textOf(data("contact-form").content).trim()).not.toBe("");
    expect(data("fixture-contact-plain").template).toBe("contact");
    expect(textOf(data("fixture-contact-plain").content).trim()).toBe("");
  });

  it("sets no page field the fixture model does not list", () => {
    const listed = new Set((fixtures.collections.find((c) => c.slug === "pages")?.fields ?? []).map((f) => f.slug));
    for (const entry of pages) {
      for (const key of Object.keys(entry.data)) expect(listed.has(key), `${entry.slug}: ${key}`).toBe(true);
    }
  });

  it("holds the About pages: one with content after the timeline, one with none", () => {
    expect(data("about").template).toBe("about");
    expect(textOf(data("about").content_after).trim()).not.toBe("");
    expect(data("fixture-about-short").template).toBe("about");
    expect(textOf(data("fixture-about-short").content_after).trim()).toBe("");
  });

  it("holds the picture cases: no alt text, a body that starts with an h1, a missing media id", () => {
    const noAlt = data("fixture-no-alt-page").feature_image as { src?: string; alt?: string };
    expect(noAlt.src).toMatch(/^\/fixture-media\//);
    expect(noAlt.alt ?? "").toBe("");
    const first = (data("fixture-h1-body").content as Array<{ style?: string }>)[0];
    expect(first?.style).toBe("h1");
    expect(data("fixture-missing-picture").feature_image).toMatchObject({ provider: "local", id: expect.stringMatching(/^fixture-absent-/) });
    expect(data("built-in-blocks").template).toBe("default");
    expect(textOf(data("built-in-blocks").content).length).toBeGreaterThan(0);
  });

  it("holds the header menu: Home, Work with me, Writing, Projects, About, Contact, then the draft page", () => {
    const items = menu("header")?.items ?? [];
    expect(items.map((i) => [i.type, i.label, i.ref ?? i.url])).toEqual([
      ["page", "Home", "pages:home"],
      ["page", "Work with me", "pages:work-with-me"],
      ["custom", "Writing", "/writing/"],
      ["custom", "Projects", "/projects/"],
      ["page", "About", "pages:about"],
      ["page", "Contact", "pages:contact"],
      ["page", "Fixture draft", "pages:fixture-draft-page"],
    ]);
  });

  it("holds the home-buttons menu: Work with me, a draft page, a protocol-relative address, Projects, then a third page", () => {
    expect((menu("home-buttons")?.items ?? []).map((i) => [i.type, i.label, i.ref ?? i.url])).toEqual([
      ["page", "Work with me", "pages:work-with-me"],
      ["page", "Fixture draft button", "pages:fixture-draft-page"],
      ["custom", "Protocol-relative button", "//example.org/"],
      ["custom", "See the projects", "/projects/"],
      ["page", "A third button", "pages:technology"],
    ]);
  });

  it("holds the footer menu: Privacy policy, Terms of use, Technology", () => {
    expect((menu("footer")?.items ?? []).map((i) => [i.type, i.label, i.ref])).toEqual([
      ["page", "Privacy policy", "pages:privacy-policy"],
      ["page", "Terms of use", "pages:terms-of-use"],
      ["page", "Technology", "pages:technology"],
    ]);
  });
});

// Spec 061 (FR-008, FR-009): the twelve fields the model dropped are set by no fixture entry.
describe("seed/fixtures.json sets none of the removed fields", () => {
  const REMOVED: Record<string, string[]> = {
    projects: ["description", "share_image", "list_image_description", "replaced_by_name", "replaced_by_url"],
    pages: ["description", "share_image"],
    career_steps: ["decision", "changed", "wish", "next_move"],
    now: ["updated"],
  };
  for (const [name, slugs] of Object.entries(REMOVED)) {
    it(`${name}: no entry carries ${slugs.join(", ")}, and the fixture model does not declare them`, () => {
      for (const entry of content[name] ?? []) for (const slug of slugs) expect(entry.data, `${name}/${entry.slug}`).not.toHaveProperty(slug);
      for (const slug of slugs) expect(field(name, slug), `${name}.${slug}`).toBeUndefined();
    });
  }
});
