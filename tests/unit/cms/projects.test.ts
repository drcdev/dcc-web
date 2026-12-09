// Mapping EmDash `projects` entries to the view shapes, and the two readers (FR-002b, FR-004, FR-005,
// FR-013, FR-014; data-model.md 1 and 2; lost rules 11, 13 to 17, 19). The CMS is replaced by a counting
// fake of its two query functions. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEmDashCollection = vi.fn();
const getEmDashEntry = vi.fn();
vi.mock("emdash", () => ({
  getEmDashCollection,
  getEmDashEntry,
  getContentSeo: (item: { data?: { seo?: unknown } }) => item.data?.seo,
}));

const { getPublishedProjects, getProjectBySlug, toProjectSummary, toProjectView } = await import("../../../src/lib/cms/projects.ts");

interface Fake {
  id: string;
  data: Record<string, unknown>;
  references?: Record<string, { entries: Fake[] }>;
}

const body = [{ _type: "block", _key: "a", children: [{ _type: "span", _key: "b", text: "Some words here" }] }];

function entry(slug: string, over: Record<string, unknown> = {}, references?: Fake["references"]): Fake {
  return {
    id: slug,
    data: {
      id: `db-${slug}`,
      title: `Title ${slug}`,
      problem: `Problem ${slug}.`,
      description: `Description ${slug}`,
      date: "2026-03-01T00:00:00.000Z",
      status: "published",
      project_status: "shipped",
      content: body,
      list_image: { id: "m1", src: "/media/a.jpg", width: 800, height: 600, alt: "A picture" },
      terms: { tag: [{ slug: "tooling", label: "Tooling" }] },
      ...over,
    },
    ...(references ? { references } : {}),
  };
}

beforeEach(() => {
  getEmDashCollection.mockReset();
  getEmDashEntry.mockReset();
});

describe("toProjectSummary", () => {
  it("fills every ProjectSummary field", () => {
    const summary = toProjectSummary(entry("hello") as never);
    expect(summary).toMatchObject({
      slug: "hello",
      href: "/projects/hello/",
      title: "Title hello",
      problem: "Problem hello.",
      status: "shipped",
      themes: [{ key: "tooling", label: "Tooling" }],
      minutesRead: 1,
      listImage: { alt: "A picture" },
    });
    expect(summary?.date).toEqual(new Date("2026-03-01T00:00:00.000Z"));
    expect(summary?.listImage?.value).toMatchObject({ id: "m1", src: "/media/a.jpg" });
  });

  it("takes themes from Tags only and ignores Categories (FR-004), once each, any number", () => {
    const terms = {
      tag: [
        { slug: "a", label: "A" },
        { slug: "a", label: "A again" },
        { slug: "b", label: "B" },
        { slug: "c", label: "C" },
        { slug: "d", label: "D" },
        { slug: "e", label: "E" },
        { slug: "f", label: "F" },
      ],
      category: [{ slug: "agentic-ai", label: "Agentic AI" }],
    };
    const themes = toProjectSummary(entry("p", { terms }) as never)?.themes;
    expect(themes?.map((theme) => theme.key)).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(toProjectSummary(entry("p", { terms: { category: terms.category } }) as never)?.themes).toEqual([]);
    expect(toProjectSummary(entry("p", { terms: undefined }) as never)?.themes).toEqual([]);
  });

  it("draws a list picture with no alt text as decorative (rule 19) and uses the description when there is one", () => {
    expect(toProjectSummary(entry("p", { list_image: { id: "m", src: "/m.jpg" } }) as never)?.listImage?.alt).toBe("");
    expect(
      toProjectSummary(entry("p", { list_image: { id: "m", src: "/m.jpg" }, list_image_description: "Boxes joined by arrows." }) as never)?.listImage?.alt,
    ).toBe("Boxes joined by arrows.");
  });

  it("has no list picture when it is missing or has no usable source", () => {
    expect(toProjectSummary(entry("p", { list_image: undefined }) as never)?.listImage).toBeUndefined();
    expect(toProjectSummary(entry("p", { list_image: {} }) as never)?.listImage).toBeUndefined();
    expect(toProjectSummary(entry("p", { list_image: null }) as never)?.listImage).toBeUndefined();
  });

  it("leaves out a list picture whose media record is gone, and keeps one that carries its storage key", () => {
    const gone = { provider: "local", id: "gone" };
    expect(toProjectSummary(entry("p", { list_image: gone }) as never)?.listImage).toBeUndefined();
    const kept = { provider: "local", id: "m", meta: { storageKey: "m.jpg" } };
    expect(toProjectSummary(entry("p", { list_image: kept }) as never)?.listImage?.value).toMatchObject(kept);
  });

  it("leaves out an unknown status pill, and an entry with no title or no slug", () => {
    expect(toProjectSummary(entry("p", { project_status: "weird" }) as never)?.status).toBeUndefined();
    expect(toProjectSummary(entry("p", { title: "" }) as never)).toBeUndefined();
    expect(toProjectSummary(entry("") as never)).toBeUndefined();
  });

  it("keeps a project with an unusable date and gives it no date, so it sorts last", () => {
    expect(toProjectSummary(entry("p", { date: "nonsense" }) as never)?.slug).toBe("p");
    expect(toProjectSummary(entry("p", { date: "nonsense" }) as never)?.date).toBeUndefined();
    expect(toProjectSummary(entry("p", { date: undefined }) as never)?.date).toBeUndefined();
  });

  it("leaves out a slug a code route owns", () => {
    expect(toProjectSummary(entry("owned") as never, new Set(["owned"]))).toBeUndefined();
    expect(toProjectSummary(entry("free") as never, new Set(["owned"]))?.slug).toBe("free");
  });

  it("leaves out a missing or unusable value and maps the rest", () => {
    const summary = toProjectSummary(entry("p", { content: "oops", problem: undefined }) as never);
    expect(summary).toMatchObject({ slug: "p", problem: "", minutesRead: 1 });
  });
});

describe("toProjectView", () => {
  const view = (over: Record<string, unknown> = {}, references?: Fake["references"], published: never[] = []) =>
    toProjectView(entry("p", over, references) as never, published, { isPreview: false });

  it("adds the id, description, body, share image, invitation and preview flag", () => {
    const result = view({ invitation: "Tell me.", share_image: { id: "s", src: "/s.jpg" } });
    expect(result).toMatchObject({ id: "db-p", description: "Description p", invitation: "Tell me.", isPreview: false });
    expect(result?.content).toEqual(body);
    expect(result?.shareImage).toBeDefined();
  });

  it("leaves out a share picture whose media record is gone, and keeps one that carries its storage key", () => {
    expect(view({ share_image: { provider: "local", id: "gone" } })?.shareImage).toBeUndefined();
    const kept = { provider: "local", id: "s", meta: { storageKey: "s.jpg" } };
    expect(view({ share_image: kept })?.shareImage).toMatchObject(kept);
  });

  it("gives the demo, the stand-in and the source as build links (https only)", () => {
    const result = view({
      demo_url: "https://demo.example.com/x",
      demo_title: "Demo name",
      stand_in_url: "https://example.com/stand",
      source_url: "https://github.com/x/y",
    });
    expect(result?.buildLinks.demo).toEqual({ href: "https://demo.example.com/x", title: "Demo name" });
    expect(result?.buildLinks.source).toBe("https://github.com/x/y");
  });

  it("leaves out the stand-in when a demo is set (rule 13) and keeps it otherwise with its label", () => {
    const both = view({ demo_url: "https://d.example.com/", stand_in_url: "https://s.example.com/" });
    expect(both?.buildLinks.standIn).toBeUndefined();
    const only = view({ stand_in_url: "https://s.example.com/", stand_in_label: "On drc.dev" });
    expect(only?.buildLinks.standIn).toEqual({ href: "https://s.example.com/", label: "On drc.dev" });
  });

  it("leaves out a build link that is not an absolute https address (FR-005, FR-014)", () => {
    const result = view({ demo_url: "http://d.example.com/", stand_in_url: "javascript:alert(1)", source_url: "/relative" });
    expect(result?.buildLinks).toEqual({});
  });

  it("names the picked replacement of a retired project and links its page (rules 14, 15)", () => {
    const replacement = entry("other", { title: "Other project" });
    const result = view(
      { project_status: "retired", replaced_by_name: "Ignored name", replaced_by_url: "https://example.com/" },
      { replaced_by: { entries: [replacement] } },
    );
    expect(result?.replacement).toEqual({ name: "Other project", href: "/projects/other/" });
  });

  it("uses the name, linked only when the address is https, when no replacement is picked (rule 16)", () => {
    const base = { project_status: "retired", replaced_by_name: "Elsewhere" };
    expect(view({ ...base, replaced_by_url: "https://example.com/x" })?.replacement).toEqual({ name: "Elsewhere", href: "https://example.com/x" });
    expect(view({ ...base, replaced_by_url: "http://example.com/x" })?.replacement).toEqual({ name: "Elsewhere" });
    expect(view({ ...base })?.replacement).toEqual({ name: "Elsewhere" });
    expect(view({ project_status: "retired", replaced_by_url: "https://example.com/x" })?.replacement).toBeUndefined();
  });

  it("ignores a replacement unless the project is retired (rule 14)", () => {
    const result = view({ project_status: "shipped", replaced_by_name: "Elsewhere" }, { replaced_by: { entries: [entry("other")] } });
    expect(result?.replacement).toBeUndefined();
  });

  it("drops a replacement that points at the project itself, and one that is a draft (rule 17)", () => {
    const retired = { project_status: "retired" };
    expect(view(retired, { replaced_by: { entries: [entry("p")] } })?.replacement).toBeUndefined();
    expect(view(retired, { replaced_by: { entries: [entry("d", { status: "draft" })] } })?.replacement).toBeUndefined();
    expect(view(retired, { replaced_by: { entries: [] } })?.replacement).toBeUndefined();
  });

  it("finds the neighbours in the published list: previous is newer, next is older", () => {
    const list = ["a", "b", "c"].map((slug, i) =>
      toProjectSummary(entry(slug, { date: new Date(Date.UTC(2026, 0, 3 - i)).toISOString() }) as never),
    );
    const middle = toProjectView(entry("b", { date: new Date(Date.UTC(2026, 0, 2)).toISOString() }) as never, list as never, { isPreview: false });
    expect(middle?.previous).toEqual({ slug: "a", title: "Title a" });
    expect(middle?.next).toEqual({ slug: "c", title: "Title c" });
  });
});

describe("getPublishedProjects", () => {
  it("issues one collection query for 100 projects (FR-002b) and returns them newest first, ties by title", async () => {
    const entries = Array.from({ length: 100 }, (_, i) => entry(`p-${i}`, { date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }));
    getEmDashCollection.mockResolvedValue({ entries, cacheHint: { tags: ["projects"] } });
    const { projects, cacheHint } = await getPublishedProjects();
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("projects", expect.objectContaining({ status: "published" }));
    expect(getEmDashEntry).not.toHaveBeenCalled();
    expect(projects).toHaveLength(100);
    expect(projects[0]?.slug).toBe("p-99");
    expect(cacheHint).toEqual({ tags: ["projects"] });
    getEmDashCollection.mockResolvedValue({
      entries: [entry("b", { title: "Same" }), entry("a", { title: "Same" }), entry("z", { title: "Aaa" }), entry("old", { date: undefined })],
      cacheHint: {},
    });
    expect((await getPublishedProjects()).projects.map((project) => project.slug)).toEqual(["z", "a", "b", "old"]);
  });

  it("orders two projects with the same date and title by slug (T083)", async () => {
    getEmDashCollection.mockResolvedValue({
      entries: [entry("b-slug", { title: "Same", date: "2026-02-01T00:00:00.000Z" }), entry("a-slug", { title: "Same", date: "2026-02-01T00:00:00.000Z" })],
      cacheHint: {},
    });
    expect((await getPublishedProjects()).projects.map((project) => project.slug)).toEqual(["a-slug", "b-slug"]);
  });

  it("sorts a retired project by date like any other status (T083, FR-002)", async () => {
    getEmDashCollection.mockResolvedValue({
      entries: [
        entry("older", { date: "2026-01-01T00:00:00.000Z" }),
        entry("retired", { date: "2026-02-01T00:00:00.000Z", project_status: "retired" }),
        entry("newer", { date: "2026-03-01T00:00:00.000Z" }),
      ],
      cacheHint: {},
    });
    expect((await getPublishedProjects()).projects.map((project) => project.slug)).toEqual(["newer", "retired", "older"]);
  });

  it("does not change the list it was given (T083)", async () => {
    const entries = [entry("old", { date: "2026-01-01T00:00:00.000Z" }), entry("new", { date: "2026-03-01T00:00:00.000Z" })];
    getEmDashCollection.mockResolvedValue({ entries, cacheHint: {} });
    await getPublishedProjects();
    expect(entries.map((e) => e.id)).toEqual(["old", "new"]);
  });

  it("leaves unusable entries out of the list", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("ok"), entry("", {}), entry("bad", { title: "" })], cacheHint: {} });
    expect((await getPublishedProjects()).projects.map((project) => project.slug)).toEqual(["ok"]);
  });

  it("throws when the query errors, never returning a short or empty list", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [], error: new Error("database unavailable"), cacheHint: {} });
    await expect(getPublishedProjects()).rejects.toThrow("database unavailable");
  });
});

describe("getProjectBySlug", () => {
  const list = [entry("a", { date: "2026-01-01T00:00:00.000Z" }), entry("b", { date: "2026-02-01T00:00:00.000Z" })];

  it("asks for the replacement reference and returns the project with both cache hints, using two queries", async () => {
    getEmDashEntry.mockResolvedValue({ entry: entry("a"), isPreview: false, cacheHint: { tags: ["a-id"] } });
    getEmDashCollection.mockResolvedValue({ entries: list, cacheHint: { tags: ["projects"] } });
    const result = await getProjectBySlug("a", { preview: false });
    expect(getEmDashEntry).toHaveBeenCalledWith("projects", "a", expect.objectContaining({ references: { replaced_by: expect.anything() } }));
    expect(result.project?.slug).toBe("a");
    expect(result.project?.previous?.slug).toBe("b");
    expect(result.cacheHint.tags).toEqual(expect.arrayContaining(["a-id", "projects"]));
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashEntry).toHaveBeenCalledTimes(1);
  });

  it("answers no project for an unknown slug and a draft outside a preview", async () => {
    getEmDashEntry.mockResolvedValue({ entry: null, isPreview: false, cacheHint: {} });
    expect((await getProjectBySlug("nope", { preview: false })).project).toBeNull();
    getEmDashEntry.mockResolvedValue({ entry: entry("d", { status: "draft" }), isPreview: false, cacheHint: {} });
    expect((await getProjectBySlug("d", { preview: false })).project).toBeNull();
  });

  it("serves a draft only when the request is a preview, and says so", async () => {
    getEmDashEntry.mockResolvedValue({ entry: entry("d", { status: "draft" }), isPreview: true, cacheHint: {} });
    getEmDashCollection.mockResolvedValue({ entries: list, cacheHint: { tags: ["projects"] } });
    const result = await getProjectBySlug("d", { preview: true });
    expect(result.project?.isPreview).toBe(true);
    expect(result.isPreview).toBe(true);
  });

  it("throws when the entry read errors", async () => {
    getEmDashEntry.mockResolvedValue({ entry: null, error: new Error("boom"), isPreview: false, cacheHint: {} });
    await expect(getProjectBySlug("a", { preview: false })).rejects.toThrow("boom");
  });
});

describe("panel and content id (spec 058, FR-001, FR-007)", () => {
  it("the summary carries the entry's content id, and leaves it out when there is none", () => {
    expect(toProjectSummary(entry("p", { id: "db-p" }) as never)?.contentId).toBe("db-p");
    expect(toProjectSummary(entry("p", { id: undefined }) as never)).not.toHaveProperty("contentId");
  });

  it("the view carries the normalised panel; an entry with no panel row has an empty panel", () => {
    const withPanel = toProjectView(entry("p", { seo: { title: "Panel", canonical: " /x/ " } }) as never, [], { isPreview: false });
    expect(withPanel?.seo).toEqual({ title: "Panel", canonical: "/x/", noIndex: false });
    expect(toProjectView(entry("p") as never, [], { isPreview: false })?.seo).toEqual({ noIndex: false });
  });
});
