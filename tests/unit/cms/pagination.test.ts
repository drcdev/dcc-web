// Pages of 12, newest first (FR-001, L1). Pure.
import { describe, expect, it } from "vitest";
import { pageHref, pageNumber, paginate } from "../../../src/lib/cms/pagination.ts";

const items = Array.from({ length: 30 }, (_, i) => i + 1);

describe("paginate", () => {
  it("slices 12 a page in the order given", () => {
    expect(paginate(items, 1)?.items).toEqual(items.slice(0, 12));
    expect(paginate(items, 2)?.items).toEqual(items.slice(12, 24));
    expect(paginate(items, 3)?.items).toEqual(items.slice(24));
  });

  it("reports the page, the page count and the neighbours", () => {
    expect(paginate(items, 2)).toMatchObject({ page: 2, totalPages: 3, hasPrev: true, hasNext: true });
    expect(paginate(items, 1)).toMatchObject({ hasPrev: false, hasNext: true });
    expect(paginate(items, 3)).toMatchObject({ hasPrev: true, hasNext: false });
  });

  it("returns nothing for a page past the last (the route answers 404)", () => {
    expect(paginate(items, 4)).toBeUndefined();
    expect(paginate(items, 0)).toBeUndefined();
    expect(paginate(items, 1.5)).toBeUndefined();
    expect(paginate(items, Number.NaN)).toBeUndefined();
  });

  it("always has a page 1, even with no posts", () => {
    expect(paginate([], 1)).toMatchObject({ items: [], totalPages: 1 });
    expect(paginate([], 2)).toBeUndefined();
  });

  it("fills exactly one page with 12 posts", () => {
    expect(paginate(items.slice(0, 12), 1)?.totalPages).toBe(1);
    expect(paginate(items.slice(0, 12), 2)).toBeUndefined();
  });
});

describe("pageHref", () => {
  it("gives page 1 the base address, with no /1/", () => {
    expect(pageHref("/writing/", 1)).toBe("/writing/");
    expect(pageHref("/writing/", 2)).toBe("/writing/2/");
    expect(pageHref("/writing/topics/agentic-ai/", 3)).toBe("/writing/topics/agentic-ai/3/");
  });
});

describe("pageNumber (the route's `[...page]` parameter)", () => {
  it("reads no parameter as page 1 and a plain number from 2 up as that page", () => {
    expect(pageNumber(undefined)).toBe(1);
    expect(pageNumber("2")).toBe(2);
    expect(pageNumber("13")).toBe(13);
  });

  it("answers nothing for page 1 with a number, zero, a non-number, a sign, a fraction or a deeper address", () => {
    for (const bad of ["1", "0", "x", "-2", "2.5", "02", "2/3", "", "2e1"]) {
      expect(pageNumber(bad), bad).toBeUndefined();
    }
  });
});
