// Component tests for the six icon components (specs/057-last-content-from-emdash, T015; contracts/removal-and-tooling.md
// PB6; FR-024b, research R9). The expected markup below was captured from the Astro SVG components
// (src/icons/*.svg imported as components) before they were replaced, rendered with the props each place passes:
// the footer, the home intro and the theme toggle use "size-6", the contact form "size-5 shrink-0", the menu
// button "size-5", always with aria-hidden="true". Each new component (src/icons/<Name>Icon.astro) must draw the
// same <svg>, attributes and children, character for character after collapsing whitespace between tags. All six
// are decorative: aria-hidden stays and none gains a role, title, focusable or label.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import GitHubIcon from "../../src/icons/GitHubIcon.astro";
import LinkedInIcon from "../../src/icons/LinkedInIcon.astro";
import MailIcon from "../../src/icons/MailIcon.astro";
import MenuIcon from "../../src/icons/MenuIcon.astro";
import MoonIcon from "../../src/icons/MoonIcon.astro";
import SunIcon from "../../src/icons/SunIcon.astro";

const COMPONENTS = {
  GitHub: GitHubIcon,
  LinkedIn: LinkedInIcon,
  Mail: MailIcon,
  Menu: MenuIcon,
  Moon: MoonIcon,
  Sun: SunIcon,
} as const;

interface Capture {
  icon: keyof typeof COMPONENTS;
  className: string;
  expected: string;
}

const CAPTURES: Capture[] = [
  { icon: "GitHub", className: "size-6", expected: "<svg viewBox=\"0 0 16 16\" width=\"24\" height=\"24\" fill=\"currentColor\" aria-hidden=\"true\" class=\"size-6\"><path fill-rule=\"evenodd\" d=\"M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.19 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z\" /></svg>" },
  { icon: "GitHub", className: "size-5 shrink-0", expected: "<svg viewBox=\"0 0 16 16\" width=\"24\" height=\"24\" fill=\"currentColor\" aria-hidden=\"true\" class=\"size-5 shrink-0\"><path fill-rule=\"evenodd\" d=\"M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.19 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z\" /></svg>" },
  { icon: "LinkedIn", className: "size-6", expected: "<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"currentColor\" aria-hidden=\"true\" class=\"size-6\"><path d=\"M22.23 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.72V1.72C24 .77 23.21 0 22.23 0zM7.12 20.45H3.56V9h3.56v11.45zM5.34 7.58c-1.14 0-2.06-.92-2.06-2.06s.92-2.06 2.06-2.06 2.06.92 2.06 2.06-.92 2.06-2.06 2.06zM20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.95v5.66h-3.56V9h3.42v1.56h.05c.48-.91 1.65-1.85 3.4-1.85 3.63 0 4.3 2.39 4.3 5.5v6.24z\" /></svg>" },
  { icon: "LinkedIn", className: "size-5 shrink-0", expected: "<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"currentColor\" aria-hidden=\"true\" class=\"size-5 shrink-0\"><path d=\"M22.23 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.46c.98 0 1.77-.77 1.77-1.72V1.72C24 .77 23.21 0 22.23 0zM7.12 20.45H3.56V9h3.56v11.45zM5.34 7.58c-1.14 0-2.06-.92-2.06-2.06s.92-2.06 2.06-2.06 2.06.92 2.06 2.06-.92 2.06-2.06 2.06zM20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.95v5.66h-3.56V9h3.42v1.56h.05c.48-.91 1.65-1.85 3.4-1.85 3.63 0 4.3 2.39 4.3 5.5v6.24z\" /></svg>" },
  { icon: "Mail", className: "size-5 shrink-0", expected: "<svg viewBox=\"0 0 16 16\" width=\"24\" height=\"24\" fill=\"currentColor\" aria-hidden=\"true\" class=\"size-5 shrink-0\"><path d=\"M1.75 2A1.75 1.75 0 0 0 0 3.75v8.5C0 13.216.784 14 1.75 14h12.5A1.75 1.75 0 0 0 16 12.25v-8.5A1.75 1.75 0 0 0 14.25 2zM1.5 3.75a.25.25 0 0 1 .25-.25h12.5a.25.25 0 0 1 .25.25v.4L8 8.4 1.5 4.15zm0 2.19 6.09 3.98a.75.75 0 0 0 .82 0L14.5 5.94v6.31a.25.25 0 0 1-.25.25H1.75a.25.25 0 0 1-.25-.25z\" /></svg>" },
  { icon: "Menu", className: "size-5", expected: "<svg viewBox=\"0 0 17 14\" width=\"24\" height=\"24\" fill=\"none\" aria-hidden=\"true\" class=\"size-5\"><path stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M1 1h15M1 7h15M1 13h15\" /></svg>" },
  { icon: "Moon", className: "size-6", expected: "<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" aria-hidden=\"true\" class=\"size-6\"><path stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 21a9 9 0 0 1-.5-17.986V3c-.354.966-.5 1.911-.5 3a9 9 0 0 0 9 9c.239 0 .254.018.488 0A9.004 9.004 0 0 1 12 21Z\" /></svg>" },
  { icon: "Sun", className: "size-6", expected: "<svg viewBox=\"0 0 24 24\" width=\"24\" height=\"24\" fill=\"none\" aria-hidden=\"true\" class=\"size-6\"><path stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 5V3m0 18v-2M7.05 7.05 5.636 5.636m12.728 12.728L16.95 16.95M5 12H3m18 0h-2M7.05 16.95l-1.414 1.414M18.364 5.636 16.95 7.05M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z\" /></svg>" },
];

/** Collapses the whitespace between tags, and runs of whitespace elsewhere, so only the markup is compared. */
function normalise(html: string): string {
  return html.trim().replace(/>\s+</g, "><").replace(/\s+/g, " ").replace(/ \/>/g, "/>");
}

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("the icon components draw the markup the SVG components drew", () => {
  for (const { icon, className, expected } of CAPTURES) {
    it(`${icon} with class "${className}"`, async () => {
      const html = await container.renderToString(COMPONENTS[icon] as never, {
        props: { class: className, "aria-hidden": "true" },
      });
      expect(normalise(html)).toBe(normalise(expected));
    });
  }

  it("keeps aria-hidden and adds no role, title, focusable or label", async () => {
    for (const [name, component] of Object.entries(COMPONENTS)) {
      const html = await container.renderToString(component as never, {
        props: { class: "size-6", "aria-hidden": "true" },
      });
      expect(html, name).toContain('aria-hidden="true"');
      expect(html, name).not.toMatch(/\s(role|focusable|aria-label|aria-labelledby)=/);
      expect(html, name).not.toMatch(/<title\b/);
    }
  });
});
