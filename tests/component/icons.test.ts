// Component tests for the six icon components (specs/057-last-content-from-emdash, T015). All six are decorative:
// aria-hidden stays and none gains a role, title, focusable or label.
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

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("the icon components are decorative", () => {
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
