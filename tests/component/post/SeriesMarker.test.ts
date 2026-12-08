// SeriesMarker: the pill-shaped "Series: Drift" / "Series: Convergence" link
// (spec 013 FR-010, FR-016c, FR-016d).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import SeriesMarker from "../../../src/components/post/SeriesMarker.astro";
import { findTopic, seriesIds } from "../../../src/config/topics.ts";
import { byName } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("SeriesMarker", () => {
  it.each(seriesIds.map((id) => [id, findTopic(id)!.name] as const))(
    "renders %s as one link reading 'Series: name' to the short address",
    async (id, name) => {
      const html = await container.renderToString(SeriesMarker, { props: { series: id } });
      const links = byName(html, "a");
      expect(links).toHaveLength(1);
      const link = links[0]!;
      expect(link.attrs.href).toBe(`/writing/${id}/`);
      expect("data-series-marker" in link.attrs).toBe(true);
      expect("aria-label" in link.attrs).toBe(false);
      expect(html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).toBe(`Series: ${name}`);
    },
  );
});
