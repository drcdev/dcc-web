// The contact template, src/layouts/templates/ContactPage.astro (slice 9, T030; contracts/page-rendering.md
// T13, T15): the title, the note as one escaped `<p>` per paragraph (markup shown as text, none when there is no
// note), the unchanged contact form, and the privacy sentence with its link to /privacy-policy/. Markup only;
// the seeded request is tests/e2e/pages-seeded.spec.ts (T13) and the browser submit is contact.spec.ts.
import { beforeAll, describe, expect, it } from "vitest";
import ContactPage from "../../../src/layouts/templates/ContactPage.astro";
import { byName, tags } from "../html.ts";
import { NAVIGATION, draw, pageView, paragraph } from "./helpers.ts";

let withNote = "";
let withoutNote = "";
let withBody = "";
let withEmptyBody = "";

beforeAll(async () => {
  const page = pageView({ template: "contact", title: "Contact", contactNote: ["First note paragraph.", "Second <b>note</b> & more."] });
  withNote = await draw(ContactPage as never, { page, navigation: NAVIGATION }, "/contact/");
  withoutNote = await draw(ContactPage as never, { page: pageView({ template: "contact", title: "Contact" }), navigation: NAVIGATION }, "/contact/");
  const bodyNote = ["Contact note paragraph."];
  withBody = await draw(ContactPage as never, { page: pageView({ template: "contact", title: "Contact", contactNote: bodyNote, content: [paragraph("Body words here.")] }), navigation: NAVIGATION }, "/contact/");
  withEmptyBody = await draw(
    ContactPage as never,
    { page: pageView({ template: "contact", title: "Contact", contactNote: bodyNote, content: [{ _type: "image", _key: "i1" }, paragraph("   ")] }), navigation: NAVIGATION },
    "/contact/",
  );
});

const noteParagraphs = (html: string) => {
  const region = /data-contact-note-body[^>]*>([\s\S]*?)<\/(?:div|section)>/.exec(html)?.[1] ?? "";
  return [...region.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((match) => match[1]!.trim());
};

describe("ContactPage", () => {
  it("draws one h1, the page title", () => {
    expect(byName(withNote, "h1")).toHaveLength(1);
    expect(withNote).toMatch(/<h1[^>]*>\s*Contact\s*<\/h1>/);
  });

  it("draws each note paragraph as one <p> and shows markup as text", () => {
    expect(noteParagraphs(withNote)).toEqual(["First note paragraph.", "Second &lt;b&gt;note&lt;/b&gt; &amp; more."]);
    expect(byName(withNote, "b")).toHaveLength(0);
  });

  it("draws no note paragraph and no empty note when there is no note", () => {
    expect(noteParagraphs(withoutNote)).toEqual([]);
    // The form's own hidden "About:" line (`#contact-project`) is empty on purpose; no other paragraph is.
    expect(withoutNote).not.toMatch(/<p(?![^>]*\bid="contact-project")[^>]*>\s*<\/p>/);
    expect(withoutNote).not.toContain("data-contact-note");
  });

  it("draws the page body in the note area instead of the contact note when the body has text", () => {
    expect(noteParagraphs(withBody)).toEqual(["Body words here."]);
    expect(withBody).not.toContain("Contact note paragraph.");
  });

  it("falls back to the contact note when the body has no text", () => {
    expect(noteParagraphs(withEmptyBody)).toEqual(["Contact note paragraph."]);
  });

  it("draws the contact form once", () => {
    for (const html of [withNote, withoutNote]) {
      expect(tags(html).filter((t) => t.name === "form" && t.attrs.id === "contact-form")).toHaveLength(1);
    }
  });

  it("owns the privacy sentence, linking /privacy-policy/ outside the form", () => {
    const privacy = /<div[^>]*data-contact-privacy[^>]*>([\s\S]*?)<\/div>/.exec(withNote)?.[1] ?? "";
    expect(privacy).toContain('href="/privacy-policy/"');
    // Ported from ContactForm.test.ts "Contact page privacy note (FR-007)": the link opens in a new tab and says so.
    expect(privacy).toMatch(/<a href="\/privacy-policy\/" target="_blank" rel="noopener">privacy policy<span class="sr-only"> \(opens in a new tab\)<\/span><\/a>/);
    expect(withNote.indexOf("data-contact-privacy")).toBeLessThan(withNote.indexOf('id="contact-form"'));
  });
});
