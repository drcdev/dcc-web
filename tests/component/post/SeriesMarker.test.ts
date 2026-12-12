// SeriesMarker: the pill-shaped "Series: Drift" / "Series: Convergence" link
// (spec 013 FR-010, FR-016c, FR-016d).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import SeriesMarker from "../../../src/components/post/SeriesMarker.astro";
import { seriesIds } from "../../../src/config/topics.ts";
import { todayTerm, topicLocals, topicLocalsWithout } from "../../helpers/topic-terms.ts";
import { byName, classList } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("SeriesMarker", () => {
  it.each(seriesIds.map((id) => [id, todayTerm(id).label] as const))(
    "renders %s as one link reading 'Series: name' to the short address",
    async (id, name) => {
      const html = await container.renderToString(SeriesMarker, { props: { series: id }, locals: topicLocals as unknown as App.Locals });
      const links = byName(html, "a");
      expect(links).toHaveLength(1);
      const link = links[0]!;
      expect(link.attrs.href).toBe(`/writing/${id}/`);
      expect("data-series-marker" in link.attrs).toBe(true);
      expect("aria-label" in link.attrs).toBe(false);
      expect(html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).toBe(`Series: ${name}`);
    },
  );

  it.each([["drift", "lavender"], ["convergence", "sage"]])("draws %s in the %s palette", async (id, colour) => {
    const html = await container.renderToString(SeriesMarker, { props: { series: id }, locals: topicLocals as unknown as App.Locals });
    const classes = classList(byName(html, "a")[0]!);
    expect(classes).toEqual(expect.arrayContaining([`border-${colour}-700`, `bg-${colour}-100`, `text-${colour}-900`]));
  });

  it("has no transition or animation", async () => {
    const html = await container.renderToString(SeriesMarker, { props: { series: "drift" }, locals: topicLocals as unknown as App.Locals });
    const cls = classList(byName(html, "a")[0]!);
    expect(cls.filter((c) => /transition|animate|duration/.test(c))).toEqual([]);
  });

  it("has a target of at least 24 by 24 CSS px (padding plus text-sm line height and a 2px border)", async () => {
    const html = await container.renderToString(SeriesMarker, { props: { series: "drift" }, locals: topicLocals as unknown as App.Locals });
    const cls = classList(byName(html, "a")[0]!);
    expect(cls).toContain("inline-block");
    expect(cls).toContain("py-1");
    expect(cls).toContain("text-sm");
  });
});

describe("SeriesMarker term wording (spec 062)", () => {
  it("reads 'Series: <term label>' from locals, escaped", async () => {
    const html = await container.renderToString(SeriesMarker, {
      props: { series: "drift" },
      locals: { topicTerms: [{ slug: "drift", label: "Drift <&>" }] } as unknown as App.Locals,
    });
    expect(html).toContain("Series: Drift &lt;&amp;&gt;");
    expect(html).not.toContain("<&>");
  });

  it("shows today's name when no terms are set", async () => {
    const html = await container.renderToString(SeriesMarker, { props: { series: "drift" }, locals: topicLocals as unknown as App.Locals });
    expect(html.replace(/<[^>]+>/g, "").trim()).toBe(`Series: ${todayTerm("drift").label}`);
  });
});

describe("SeriesMarker with no Category term (spec 063)", () => {
  it("draws nothing for a series with no term", async () => {
    const html = await container.renderToString(SeriesMarker, { props: { series: "drift" }, locals: topicLocalsWithout("drift") });
    expect(html.trim()).toBe("");
  });
});
