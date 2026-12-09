// Unit tests for the HTML validity helper (issue #263, W3): a pure function over a string, so unit is its layer.
import { describe, expect, it } from "vitest";
import { htmlErrors } from "../../helpers/html-validity.ts";

const doc = (body: string) =>
  `<!doctype html><html lang="en"><head><title>t</title></head><body>${body}</body></html>`;

describe("htmlErrors", () => {
  it("accepts a minimal valid document", async () => {
    expect(await htmlErrors(doc("<main><h1>Hi</h1></main>"))).toEqual([]);
  });

  it("reports a duplicate id", async () => {
    const errors = await htmlErrors(doc('<main><p id="a">x</p><p id="a">y</p></main>'));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^no-dup-id \d+:\d+ /);
  });

  it("reports two main elements", async () => {
    const errors = await htmlErrors(doc("<main>a</main><main>b</main>"));
    expect(errors.some((e) => e.startsWith("no-multiple-main "))).toBe(true);
  });

  it("reports an element that is not permitted in its parent", async () => {
    const errors = await htmlErrors(doc("<main><ul><div></div></ul></main>"));
    expect(errors.some((e) => e.startsWith("element-permitted-content "))).toBe(true);
  });
});
