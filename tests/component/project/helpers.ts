// Shared setup for the project component tests. The first half (`listImage`, `themes`, `allLinks`) is what
// the slice 10 components take as props, built from the EmDash reader's shapes (`ProjectSummary`, `ProjectView`
// in src/lib/cms/projects.ts); none reads `Astro.locals.project`, which no longer exists (T018).
// The second half (`makeProject`, `renderWithProject`, `image`) serves the tests of the file-based story-part
// components (OptionsTable, PartPicture, ProjectPart); Phase 7 (T046) deletes them and this half with them.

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

// ---- File-based story parts (deleted with their components in Phase 7) ----
import type { AstroComponentFactory } from "astro/runtime/server/index.js";
import type { OptionsComparison } from "../../../src/content/collections/project-rules.ts";
import { render as renderComponent } from "../sections/helpers.ts";

export const image = { src: "/_astro/sample.abc123.png", width: 64, height: 48, format: "png" } as const;

export function makeProject(overrides: Record<string, unknown> = {}) {
  return {
    slug: "focus-pocus",
    file: "src/content/projects/focus-pocus.mdx",
    data: {
      title: "Focus Pocus",
      problem: "Managing OmniFocus meant switching apps.",
      description: "How Focus Pocus works.",
      themes: ["AI integration"],
      status: "experiment",
      visual: { kind: "image", src: image, alt: "Index" },
      date: new Date("2025-06-01"),
      draft: false,
      visuals: {
        screenshot: { kind: "image", src: image, alt: "A screenshot of the tool", part: "build" },
        architecture: {
          kind: "diagram",
          src: image,
          alt: "Boxes joined by arrows",
          description: "Three boxes in a row.",
          part: "options",
        },
      },
      ...overrides,
    },
    comparison: {
      optionHeader: "Option",
      constraints: [{ label: "Works on macOS" }, { label: "Natural-language dates" }],
      options: [
        { name: "URL scheme", chosen: false, fits: ["yes", "no"] },
        { name: "JXA", chosen: true, fits: ["yes", "partly"] },
      ],
    } satisfies OptionsComparison,
  };
}

export function renderWithProject(
  component: AstroComponentFactory,
  props: Record<string, unknown> = {},
  slot?: string,
  project: ReturnType<typeof makeProject> = makeProject(),
) {
  return renderComponent(component, props, slot, { project });
}
