// Shared setup for the project component tests: `listImage`, `themes` and `allLinks` are what
// the slice 10 components take as props, built from the EmDash reader's shapes (`ProjectSummary`, `ProjectView`
// in src/lib/cms/projects.ts); none reads `Astro.locals.project`, which no longer exists (T018).

/** What the EmDash reader gives a row: the list picture is an image value with the alt text beside it. */
export function listImage(slug: string, extra: Record<string, unknown> = {}) {
  return {
    value: {
      id: `media-${slug}`,
      src: `https://example.test/_emdash/api/media/file/${slug}.png`,
      alt: `Index picture for ${slug}`,
      width: 1600,
      height: 900,
      ...extra,
    },
    alt: `Index picture for ${slug}`,
  };
}

/** The themes of a project as the reader returns them: the slug is the filter key, the label is shown. */
export const themes = [
  { key: "ai-integration", label: "AI integration" },
  { key: "macos", label: "macOS" },
];

/** The build links of a project (`ProjectView.buildLinks`). */
export const allLinks = {
  demo: { href: "https://demo.example.test/focus-pocus", title: "Focus Pocus live" },
  standIn: { href: "https://example.test/focus-pocus", label: "Focus Pocus stand-in" },
  source: "https://github.com/example/focus-pocus",
};
