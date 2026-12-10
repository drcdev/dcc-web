// Shared setup for the page template component tests (slice 9, T030; contracts/page-rendering.md; data-model.md
// section 3): a `PageView` builder, a fixed pair of menus and one render helper. The templates read only a
// `PageView` and the menus, so these tests feed them directly; they prove markup. What a visitor sees from the
// seeded data is proved by tests/e2e/pages-seeded.spec.ts, not here.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { SiteNavigation } from "../../../src/lib/cms/navigation.ts";
import type { PageView } from "../../../src/lib/cms/pages.ts";

export const ORIGIN = "https://www.doncoleman.ca";

export const NAVIGATION: SiteNavigation = {
  header: [
    { label: "Home", href: "/", external: false },
    { label: "Writing", href: "/writing/", external: false },
  ],
  footer: [{ label: "Privacy policy", href: "/privacy-policy/", external: false }],
};

/** A Portable Text paragraph. */
export const paragraph = (text: string, key = text): unknown => ({
  _type: "block",
  _key: `b-${key}`,
  style: "normal",
  markDefs: [],
  children: [{ _type: "span", _key: `s-${key}`, text, marks: [] }],
});

export const picture = (alt: string, caption?: string) => ({
  provider: "external",
  id: "fixture-picture",
  src: "https://example.test/picture.jpg",
  alt,
  ...(caption ? { caption } : {}),
});

export function pageView(overrides: Partial<PageView> = {}): PageView {
  return {
    id: "01FIXTURE",
    path: "/fixture/",
    template: "default",
    title: "A fixture page",
    description: "A fixture description.",
    intro: { links: [] },
    contactNote: [],
    content: [],
    contentAfter: [],
    isPreview: false,
    seo: { noIndex: false },
    ...overrides,
  } as PageView;
}

/**
 * Draws a component with a page and the menus. A component that cannot take these props yet throws while it
 * draws; that is reported as no markup, so each case fails on what it expects to see and not on the throw.
 */
export async function draw(component: AstroComponentFactory, props: Record<string, unknown>, path = "/fixture/"): Promise<string> {
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  return container
    .renderToString(component, { partial: false, props, request: new Request(`${ORIGIN}${path}`), slots: { default: "<p>Slot body.</p>" } })
    .catch(() => "");
}
