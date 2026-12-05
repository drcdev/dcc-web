// Unit tests for the results link grammar (contracts/results-link.md).
import { describe, expect, it } from "vitest";
import { ASSESSMENT_PATH, decodeResult, encodeResult, postUrl, resultFromLocation, resultUrl } from "../../../src/lib/assessment/result-link.ts";

const result = { version: "3fa9c2d0", date: "2026-10-11", sums: [7, 12, 15, 9, 3] };

describe("encodeResult", () => {
  it("writes version, compact date and the five sums", () => {
    expect(encodeResult(result)).toBe("result=3fa9c2d0.20261011.7-12-15-9-3");
  });

  it.each([
    ["a sum below 3", { ...result, sums: [2, 12, 15, 9, 3] }],
    ["a sum above 15", { ...result, sums: [7, 16, 15, 9, 3] }],
    ["a fractional sum", { ...result, sums: [7, 12.5, 15, 9, 3] }],
    ["four sums", { ...result, sums: [7, 12, 15, 9] }],
    ["six sums", { ...result, sums: [7, 12, 15, 9, 3, 3] }],
    ["an upper-case version", { ...result, version: "3FA9C2D0" }],
    ["a short version", { ...result, version: "3fa9" }],
    ["an impossible date", { ...result, date: "2026-02-30" }],
  ])("throws on %s", (_name, bad) => {
    expect(() => encodeResult(bad)).toThrow();
  });
});

describe("decodeResult", () => {
  it("round-trips, with or without the leading #", () => {
    const fragment = encodeResult(result);
    expect(decodeResult(`#${fragment}`)).toEqual({ kind: "result", result });
    expect(decodeResult(fragment)).toEqual({ kind: "result", result });
  });

  it.each(["", "#", "#mindset-shift-1", "#result", "#results=3fa9c2d0.20261011.7-12-15-9-3"])(
    "returns none for %j (empty or an ordinary anchor)",
    (hash) => {
      expect(decodeResult(hash)).toEqual({ kind: "none" });
    },
  );

  it.each([
    "#result=",
    "#result=3fa9c2d0.20261011.7-12-15-9",
    "#result=3fa9c2d0.20261011.7-12-15-9-3-3",
    "#result=3fa9c2d0.20261011.7-12-15-9-2",
    "#result=3fa9c2d0.20261011.7-12-16-9-3",
    "#result=3fa9c2d0.20261011.07-12-15-9-3",
    "#result=3fa9c2d0.20261011.+7-12-15-9-3",
    "#result=3FA9C2D0.20261011.7-12-15-9-3",
    "#result=3fa9c2d.20261011.7-12-15-9-3",
    "#result=3fa9c2d0.20260230.7-12-15-9-3",
    "#result=3fa9c2d0.20261301.7-12-15-9-3",
    "#result=3fa9c2d0.2026101.7-12-15-9-3",
    "#result=3fa9c2d0.20261011.7-12-15-9-3&x=1",
    "#result=3fa9c2d0.20261011.7-12-15-9-3.",
    "#result=3fa9c2d0.20261011.a-12-15-9-3",
  ])("returns malformed for %s", (hash) => {
    expect(decodeResult(hash)).toEqual({ kind: "malformed" });
  });

  it("accepts a date in the future", () => {
    expect(decodeResult("#result=3fa9c2d0.29991231.7-12-15-9-3").kind).toBe("result");
  });
});

describe("resultUrl", () => {
  it("always points at the assessment page, whatever page the reader is on, and drops any query string (FR-019, FR-020, A2)", () => {
    expect(ASSESSMENT_PATH).toBe("/interactive/wayfinder/");
    // The browser's `location` carries a path and a query string too; only its origin is used.
    const onPage = { origin: "https://example.test", pathname: "/interactive/wayfinder/", search: "?utm=1" };
    const onPost = { origin: "https://example.test", pathname: "/writing/a-post/" };
    expect(resultUrl(onPage, result)).toBe(
      "https://example.test/interactive/wayfinder/#result=3fa9c2d0.20261011.7-12-15-9-3",
    );
    expect(resultUrl(onPost, result)).toBe(
      "https://example.test/interactive/wayfinder/#result=3fa9c2d0.20261011.7-12-15-9-3",
    );
  });
});

describe("resultFromLocation (A7: a link made before the move shows no result)", () => {
  const fragment = "#result=3fa9c2d0.20261011.7-12-15-9-3";

  it("reads the result on the assessment page", () => {
    expect(resultFromLocation({ pathname: "/interactive/wayfinder/", hash: fragment }).kind).toBe("result");
  });

  it.each(["/writing/a-post/", "/writing/a-post", "/", "/interactive/", "/interactive/wayfinder/extra/"])(
    "shows no result for the same fragment on %s, such as the post address an old link used",
    (pathname) => {
      expect(resultFromLocation({ pathname, hash: fragment })).toEqual({ kind: "none" });
    },
  );

  it("still tells an unreadable result on the assessment page from no result", () => {
    expect(resultFromLocation({ pathname: "/interactive/wayfinder/", hash: "#result=junk" })).toEqual({ kind: "malformed" });
    expect(resultFromLocation({ pathname: "/interactive/wayfinder/", hash: "" })).toEqual({ kind: "none" });
  });
});

describe("postUrl", () => {
  it("is the post's full address on the page's origin, with no fragment (FR-019a)", () => {
    expect(postUrl({ origin: "https://example.test" }, "/writing/a-post/")).toBe("https://example.test/writing/a-post/");
  });
});
