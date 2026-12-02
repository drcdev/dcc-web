// Shared setup for the section component tests: one container, and small helpers
// to render a section with props and default-slot HTML.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

let container: AstroContainer | undefined;

export async function render(
  component: AstroComponentFactory,
  props: Record<string, unknown> = {},
  slot?: string,
  locals?: Record<string, unknown>,
  /** Named slots (for example `{ note: "<p>…</p>" }`), rendered beside the default slot. */
  slots: Record<string, string> = {},
): Promise<string> {
  container ??= await AstroContainer.create();
  return container.renderToString(component, {
    props,
    slots: { ...(slot === undefined ? {} : { default: slot }), ...slots },
    ...(locals ? { locals: locals as unknown as App.Locals } : {}),
  });
}

/** What Astro's Markdown pipeline renders for `![alt](./images/x.png)`: an optimised, hashed file with size. */
export const optimisedImage = (alt = "A plain rectangle") =>
  `<p><img src="/_astro/sample.abc123.png" alt="${alt}" width="64" height="48" loading="lazy" decoding="async"></p>`;
