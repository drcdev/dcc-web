// The shared content helper (tests/helpers/content.ts) reads src/content/** for the tests, so no
// test needs to name a real post or project. Unit layer: it reads files and builds nothing. Each
// assertion compares the helper with the files themselves, never with today's slugs.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { filesUnder } from "../../helpers/files.ts";
import { seriesIds } from "../../../src/config/topics.ts";
import {
  inBuild,
  isSample,
  landingPages,
  pages,
  pickedStory,
  posts,
  projects,
  readEntries,
  realPosts,
  postsWithAssessment,
  seriesPost,
  sitemapPaths,
} from "../../helpers/content.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Every `.mdx` file path (below the collection folder) that is content: not `_*`, not under `images/`. */
function filesIn(dir: string): string[] {
  return filesUnder(dir)
    .map((file) => relative(dir, file).split(sep).join("/"))
    .filter((path) => {
      const segments = path.split("/");
      const name = segments.pop()!;
      return name.endsWith(".mdx") && !name.startsWith("_") && !segments.includes("images");
    });
}

const collections = { pages, posts, projects } as const;

describe.each(Object.entries(collections))("the %s entries", (name, entries) => {
  const dir = join(root, "src/content", name);
  const files = filesIn(dir).map((file) => `src/content/${name}/${file}`);

  it("holds every content file exactly once", () => {
    // The landing files sit in the pages folder but are read as `landingPages`, not as pages.
    const read = name === "pages" ? [...entries, ...landingPages] : entries;
    expect(read.map((entry) => entry.file).sort()).toEqual([...files].sort());
    expect(new Set(entries.map((entry) => entry.address)).size).toBe(entries.length);
  });

  it("takes each draft flag from the file's draft line", () => {
    for (const entry of entries) {
      const source = readFileSync(join(root, entry.file), "utf-8");
      const line = /^draft:\s*(true|false)\s*$/m.exec(source)?.[1];
      expect(entry.draft, entry.file).toBe(line === "true");
      if (entry.collection === "pages") {
        const visible = /^visible:\s*(true|false)\s*$/m.exec(source)?.[1];
        expect(entry.visible, entry.file).toBe(visible !== "false");
      }
      expect(entry.title, entry.file).toBeTruthy();
      expect(entry.body.length, entry.file).toBeGreaterThan(0);
    }
  });
});

describe("addresses", () => {
  it("puts posts under /writing/ and projects under /projects/", () => {
    for (const post of posts) expect(post.address).toBe(`/writing/${post.slug}/`);
    for (const project of projects) expect(project.address).toBe(`/projects/${project.slug}/`);
  });

  it("gives a page its own address, and a nested page its folder", () => {
    for (const page of pages) {
      const path = page.file.replace("src/content/pages/", "").replace(/\.mdx$/, "").replace(/\/?index$/, "");
      expect(page.address).toBe(path === "" ? "/" : `/${path}/`);
    }
    expect(pages.some((page) => page.address.startsWith("/privacy/"))).toBe(true);
  });
});

describe("build modes", () => {
  it("leaves out exactly the draft posts and projects of a production build", () => {
    for (const entries of [posts, projects]) {
      expect(inBuild(entries, { production: true })).toEqual(entries.filter((entry) => !entry.draft));
      expect(inBuild(entries, { production: false })).toEqual(entries);
    }
  });

  it("leaves out the not-visible pages of a production build and keeps every page otherwise", () => {
    expect(inBuild(pages, { production: true })).toEqual(pages.filter((page) => page.visible));
    expect(inBuild(pages, { production: false })).toEqual(pages);
    // Neutral stand-ins: a draft page stays in a production build, a not-visible one does not.
    const stand = (visible: boolean, draft: boolean) => ({ ...pages[0]!, visible, draft });
    const shown = stand(true, true);
    const hidden = stand(false, false);
    expect(inBuild([shown, hidden], { production: true })).toEqual([shown]);
    expect(inBuild([shown, hidden], { production: false })).toEqual([shown, hidden]);
  });

  it("reads the landing files apart from the pages", () => {
    expect(landingPages.length).toBeGreaterThan(0);
    for (const landing of landingPages) expect(pages).not.toContain(landing);
  });
});

describe("the sample post", () => {
  it("matches only sample-* posts", () => {
    for (const post of posts) expect(isSample(post), post.slug).toBe(post.slug.startsWith("sample-"));
    expect(realPosts).toEqual(posts.filter((post) => !isSample(post)));
  });
});

describe("sitemapPaths", () => {
  it("lists the built sitemap: the published pages not drawn on request, the projects index, the self-assessment page and each visible project", () => {
    for (const production of [true, false]) {
      const paths = sitemapPaths({ production });
      expect(new Set(paths).size).toBe(paths.length);
      // A draft page is built with noindex and left out of the sitemap (issue #119).
      // A page with visible: false is also left out (029; it is not built on production).
      // The home page and About are drawn on request and listed by sitemap-writing.xml (slice 8, FR-026).
      for (const page of pages) {
        const drawnOnRequest = page.address === "/" || page.address === "/about/";
        expect(paths.includes(page.address), page.address).toBe(!drawnOnRequest && !page.draft && (page.visible || !production));
      }
      for (const listing of ["/projects/", "/interactive/wayfinder/"]) expect(paths).toContain(listing);
      for (const entry of inBuild(projects, { production })) expect(paths).toContain(entry.address);
      for (const entry of projects.filter((item) => item.draft && production)) expect(paths).not.toContain(entry.address);
      // Nothing under /writing/: those pages are drawn on request from EmDash.
      expect(paths.filter((path) => path.startsWith("/writing/"))).toEqual([]);
    }
  });
});

describe("readEntries", () => {
  it("reads the fixture projects and skips the broken folder and images", () => {
    const fixtures = readEntries("projects", "tests/fixtures/projects");
    const names = readdirSync(join(root, "tests/fixtures/projects")).filter((name) => name.endsWith(".mdx"));
    expect(fixtures.map((entry) => entry.slug).sort()).toEqual(names.map((name) => name.replace(".mdx", "")).sort());
    expect(fixtures.length).toBeGreaterThan(0);
    expect(fixtures.every((entry) => !entry.file.includes("/broken/"))).toBe(true);
    for (const entry of fixtures) expect(existsSync(join(root, entry.file))).toBe(true);
  });
});

describe("picked entries", () => {
  it("picks a story that has a build link", () => {
    const data = pickedStory.data as { source?: unknown; demo?: unknown; standIn?: unknown };
    expect(pickedStory.collection).toBe("projects");
    expect(Boolean(data.source ?? data.demo ?? data.standIn)).toBe(true);
  });

  it("picks the newest real post that is in a series", () => {
    const tagged = realPosts.filter((post) => (post.data.topics as string[]).some((id) => seriesIds.includes(id as never)));
    expect(seriesPost.collection).toBe("posts");
    expect(tagged).toContain(seriesPost);
    const newest = Math.max(...tagged.map((post) => (post.data.date as Date).getTime()));
    expect((seriesPost.data.date as Date).getTime()).toBe(newest);
  });
});

describe("postsWithAssessment", () => {
  it("returns exactly the real posts whose body renders the block, each with its parsed data file", () => {
    const expected = realPosts.filter((post) => /<SelfAssessment\b/.test(post.body)).map((post) => post.slug);
    const found = postsWithAssessment();
    expect(found.map(({ post }) => post.slug)).toEqual(expected);
    for (const { id, assessment } of found) {
      expect(id.length).toBeGreaterThan(0);
      expect(assessment.shifts).toHaveLength(5);
    }
  });
});
