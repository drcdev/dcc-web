// Component tests for <SelfAssessment> (contracts/assessment-ui.md U1, U2, U18; FR-001 to FR-003). Slice 11 (T013, SA3):
// the block takes its definition from the data module (src/data/assessments/wayfinder.ts) and its id helpers from
// src/lib/assessment/ids.ts; nothing here imports or mocks the old lookup (src/lib/assessment/lookup.ts).
import { describe, expect, it } from "vitest";
import SelfAssessment from "../../../src/components/assessment/SelfAssessment.astro";
import { wayfinder } from "../../../src/data/assessments/wayfinder.ts";
import { assessmentContentId, headingId } from "../../../src/lib/assessment/ids.ts";
import { statementSetVersion } from "../../../src/lib/assessment/version.ts";
import { sampleAssessment } from "../../helpers/assessment.ts";
import { byName, tags } from "../html.ts";
import { render } from "../sections/helpers.ts";

const data = sampleAssessment();
const FILE = "src/pages/interactive/wayfinder.astro";

// The dev-mode container adds data-astro-source attributes; the built page has none.
const html = (await render(SelfAssessment, { assessment: "sample", data }, undefined, { pageFile: FILE })).replace(
  / data-astro-source-(?:file|loc)="[^"]*"/g,
  "",
);

/** The element's inner HTML, from the first tag matching `open` to its closing tag (no nesting of the same name). */
const inner = (open: RegExp, name: string): string => {
  const start = open.exec(html);
  if (!start) throw new Error(`no ${open}`);
  const from = start.index + start[0].length;
  return html.slice(from, html.indexOf(`</${name}>`, from));
};
const textOfHtml = (fragment: string) => fragment.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** Fifteen statements, one per radio group, and the page's own title: the block drawn from the module itself (SA3). */
const fromModule = (await render(SelfAssessment, { assessment: "wayfinder" }, undefined, { pageFile: FILE })).replace(/ data-astro-source-(?:file|loc)="[^"]*"/g, "");
const fieldsets = [...html.matchAll(/<fieldset\b[\s\S]*?<\/fieldset>/g)].map((m) => m[0]);

describe("SelfAssessment from the module (SA3)", () => {
  it("draws the module's title, its five shifts and fifteen statements when no data is passed", () => {
    expect(wayfinder.title.trim(), "the module holds a definition").not.toBe("");
    expect(textOfHtml(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(fromModule)![1]!)).toBe(wayfinder.title);
    expect(fromModule).toContain(`data-version="${statementSetVersion(wayfinder.shifts)}"`);
    expect([...fromModule.matchAll(/<fieldset\b/g)]).toHaveLength(15);
    for (const shift of wayfinder.shifts) for (const statement of shift.statements) expect(textOfHtml(fromModule), statement.slice(0, 30)).toContain(statement.replace(/\s+/g, " ").trim().slice(0, 40));
  });
});

describe("SelfAssessment markup", () => {
  it("is one section named by its own level-2 heading, carrying the statement set version (FR-019)", () => {
    const sections = byName(html, "section").filter((t) => "data-assessment" in t.attrs);
    expect(sections).toHaveLength(1);
    expect(sections[0]!.attrs["data-assessment"]).toBe("sample");
    expect(sections[0]!.attrs["data-version"]).toBe(statementSetVersion(data.shifts));
    expect(sections[0]!.attrs["aria-labelledby"]).toBe(headingId(data.title));
    const own = html.slice(html.indexOf("<section"), html.indexOf("<details"));
    const heading = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/.exec(own);
    expect(heading, "the block draws a level-2 heading before the details element").not.toBeNull();
    expect(/\bid="([^"]+)"/.exec(heading![1]!)?.[1]).toBe(headingId(data.title));
    expect(textOfHtml(heading![2]!)).toBe(data.title);
    expect(byName(html, "h1")).toHaveLength(0);
  });

  it("names no id that is missing: every aria reference and in-page link points at an id the block holds (FR-019a)", () => {
    const ids = new Set(tags(html).flatMap((t) => (t.attrs.id ? [t.attrs.id] : [])));
    for (const tag of tags(html)) {
      for (const name of ["aria-labelledby", "aria-describedby", "aria-controls"]) {
        for (const id of (tag.attrs[name] ?? "").split(/\s+/).filter(Boolean)) {
          // Error messages are shown on demand but are in the markup; only the block's own ids are named.
          expect(ids.has(id), `${name}="${id}" on <${tag.name}>`).toBe(true);
        }
      }
      if (tag.name === "a") expect(tag.attrs.href ?? "", "no link in the block points at a post heading").not.toMatch(/^#mindset/);
    }
    expect(html).not.toMatch(/data-assessment-link|data-low-link/);
  });

  it("puts everything in one details element, collapsed, opened by a summary reading Take the self-assessment (FR-001a)", () => {
    const details = byName(html, "details");
    expect(details).toHaveLength(1);
    expect(details[0]!.attrs.open).toBeUndefined();
    expect("data-assessment-details" in details[0]!.attrs).toBe(true);
    const summary = /<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>/.exec(html);
    expect(summary, "the summary is the first child of details").not.toBeNull();
    expect(textOfHtml(summary![1]!)).toBe("Take the self-assessment");
    // Every control, the statement list and the containers sit inside the details element.
    const inside = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    for (const marker of ["data-assessment-nojs", "data-assessment-app", "data-assessment-form", "data-assessment-results", "data-assessment-earlier"]) {
      expect(inside).toContain(marker);
    }
  });

  it("gives the content inside the details the title-card link's target id (FR-001a)", () => {
    const content = tags(html).filter((t) => "data-assessment-content" in t.attrs);
    expect(content).toHaveLength(1);
    expect(content[0]!.attrs.id).toBe(assessmentContentId(data.title));
    expect(assessmentContentId(data.title)).not.toBe(headingId(data.title));
    const inside = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    expect(inside).toContain(`id="${assessmentContentId(data.title)}"`);
  });

  it("has five shift groups of three statement fieldsets of five labelled radios (U2)", () => {
    expect(tags(html).filter((t) => t.attrs.role === "group")).toHaveLength(5);
    expect(fieldsets).toHaveLength(15);
    for (const fieldset of fieldsets) {
      const radios = byName(fieldset, "input").filter((t) => t.attrs.type === "radio");
      expect(radios.map((radio) => radio.attrs.value)).toEqual(["1", "2", "3", "4", "5"]);
      expect(new Set(radios.map((radio) => radio.attrs.name)).size).toBe(1);
      const labels = [...fieldset.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].map((m) => textOfHtml(m[1]!));
      expect(labels).toEqual(data.scale);
      expect(textOfHtml(/<legend\b[^>]*>([\s\S]*?)<\/legend>/.exec(fieldset)![1]!)).toMatch(/statement \d\./);
    }
  });

  it("names each group by its shift with an h3", () => {
    const groups = [...html.matchAll(/<div\b[^>]*role="group"[^>]*>[\s\S]*?<h3\b([^>]*)>([\s\S]*?)<\/h3>/g)];
    expect(groups.map((m) => textOfHtml(m[2]!))).toEqual(data.shifts.map((shift) => shift.name));
    const labelled = tags(html).filter((t) => t.attrs.role === "group").map((t) => t.attrs["aria-labelledby"]);
    const headingIds = groups.map((m) => /id="([^"]+)"/.exec(m[1]!)?.[1]);
    expect(labelled).toEqual(headingIds);
  });

  it("makes every button type=button so the form can never submit answers as a request (FR-016)", () => {
    const buttons = byName(html, "button");
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button.attrs.type).toBe("button");
    expect(byName(html, "form")[0]!.attrs.action).toBeUndefined();
  });

  it("lists every statement for readers without JavaScript (U18)", () => {
    const list = inner(/<div\b[^>]*data-assessment-nojs[^>]*>/, "ul").split("</div>")[0]!;
    expect(textOfHtml(list)).toMatch(/JavaScript/);
    const items = [...html.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => textOfHtml(m[1]!));
    expect(items).toEqual(data.shifts.flatMap((shift) => shift.statements));
    expect(list).not.toMatch(/<input|<button/);
  });

  it("has a polite status region and empty result and error containers", () => {
    expect(tags(html).some((t) => t.attrs.role === "status" && "data-assessment-status" in t.attrs)).toBe(true);
    expect(textOfHtml(inner(/<div\b[^>]*data-assessment-results[^>]*>/, "div"))).toBe("");
    expect(textOfHtml(inner(/<div\b[^>]*data-assessment-errors[^>]*>/, "div"))).toBe("");
  });

  it("carries one JSON data attribute with the text the browser needs and no answers", () => {
    const section = byName(html, "section").find((t) => "data-assessment" in t.attrs)!;
    const attribute = section.attrs["data-assessment-data"]!;
    const parsed = JSON.parse(attribute) as { post: string; shifts: Record<string, string>[]; scale: string[] };
    expect(parsed.shifts.map((shift) => [shift.name, shift.from, shift.to])).toEqual(data.shifts.map((shift) => [shift.name, shift.from, shift.to]));
    // The post's address is the one link the result and the printable sheet carry (FR-019a); no section anchors.
    expect(parsed.post).toBe(data.post);
    for (const shift of parsed.shifts) expect(Object.keys(shift).sort()).toEqual(["from", "name", "practicalApplication", "to"]);
    expect(parsed.scale).toEqual(data.scale);
    expect(Object.keys(parsed).sort()).toEqual(["post", "scale", "shifts", "title"]);
    expect(tags(html).filter((t) => t.name === "input" && "checked" in t.attrs)).toHaveLength(0);
  });
});
