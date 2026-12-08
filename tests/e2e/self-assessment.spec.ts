// The Wayfinder self-assessment on its own page, /interactive/wayfinder/, in a real browser (slice 8, FR-019 and
// FR-019a; contracts/post-rendering.md A1 to A7; specs/037-wayfinder-self-assessment contracts/assessment-ui.md).
// It runs on the fixture site (4321, project `sections`): the page is built from the repository's own
// assessment data module (src/data/assessments/wayfinder.ts, slice 11), so the expectations come from that module and
// editing its statements needs no change here.
// This file keeps the journey and what only a browser can show (focus, the spoken status message, copy, print,
// layout, the network and the policy). Scoring, the result-link grammar and the markup are checked below E2E,
// in tests/unit/assessment/ and tests/component/assessment/.
import { createHash } from "node:crypto";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { wayfinder } from "../../src/data/assessments/wayfinder.ts";
import { cspViolations, recordCspViolations } from "./csp-violations.ts";
import { encodeResult } from "../../src/lib/assessment/result-link.ts";
import { statementSetVersion } from "../../src/lib/assessment/version.ts";

const PATH = "/interactive/wayfinder/";
// Slice 11 (T013): the definition is the data module the page itself imports, so the expectations come from it.
const assessment = wayfinder;
const SHIFTS = assessment.shifts;
const STATEMENT_COUNT = SHIFTS.length * 3;
const VERSION = statementSetVersion(SHIFTS);
const OTHER_VERSION = VERSION === "ffffffff" ? "eeeeeeee" : "ffffffff";
const EARLIER_SUMS = [6, 9, 12, 7, 15];
const linkFor = (version = VERSION, sums = EARLIER_SUMS) => `${PATH}#${encodeResult({ version, date: "2026-09-01", sums })}`;

const root = (page: Page) => page.locator("[data-assessment]");
const details = (page: Page) => page.locator("[data-assessment] details[data-assessment-details]");
const summary = (page: Page) => details(page).locator("> summary");
const isOpen = (page: Page) => details(page).evaluate((node) => (node as HTMLDetailsElement).open);
const statement = (page: Page, shift: number, index: number) => page.locator(`[data-statement="${shift}.${index}"]`);
const show = (page: Page) => page.locator("[data-assessment-show]").click();
const earlier = (page: Page) => page.locator("[data-assessment-earlier]");
const oneLine = (text: string) => text.replace(/\s+/g, " ");

/** Waits until the module has started (the block is in the first screen, so it loads at once). */
async function ready(page: Page) {
  await expect(root(page)).toHaveAttribute("data-assessment-ready", "true");
}

/** Opens the collapsed block with its "Take the self-assessment" button (FR-001a). */
async function expand(page: Page) {
  if (!(await isOpen(page))) await summary(page).click();
  await expect(details(page)).toHaveAttribute("open", "");
}

async function open(page: Page, path = PATH) {
  await page.goto(path);
  await ready(page);
  await expand(page);
}

/** A hash-only change would not reload the page, so leave it first. */
async function openLink(page: Page, url = linkFor()) {
  await page.goto("about:blank");
  await page.goto(url);
  await ready(page);
}

/** Answers every statement; `values[shift][index]` is 1 to 5. */
async function answer(page: Page, values: number[][]) {
  for (let s = 0; s < SHIFTS.length; s++) {
    for (let i = 0; i < 3; i++) {
      await statement(page, s, i).getByLabel(assessment.scale[values[s]![i]! - 1]!, { exact: true }).check();
    }
  }
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const ALL = (value: number) => SHIFTS.map(() => [value, value, value]);
// Shift 0 low (2.0), shift 1 middle (3.0), shift 2 high (4.0), shift 3 low (2.3), shift 4 high (5.0).
const MIXED = [[1, 2, 3], [3, 3, 3], [4, 4, 4], [2, 2, 3], [5, 5, 5]];
// Shift 3 lowest (1.3), shift 0 low (2.0), the rest at 3 or above: weakest first is shifts 3 then 0,
// which is not the order of the shifts.
const WEAKEST = [[1, 2, 3], [3, 3, 3], [4, 4, 4], [1, 1, 2], [5, 5, 5]];
const WEAKEST_ORDER = [3, 0];

test.describe("the assessment page (FR-019, A1, A6)", () => {
  test("has one title, an introduction and a link to the post, then the collapsed assessment with its own heading", async ({ page }) => {
    await page.goto(PATH);
    await ready(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const postLink = page.locator("main").getByRole("link", { name: "Read the Wayfinder post" });
    await expect(postLink).toHaveCount(1);
    await expect(postLink).toHaveAttribute("href", assessment.post);
    const headingId = (await root(page).getAttribute("aria-labelledby"))!;
    const heading = page.locator(`[id="${headingId}"]`);
    await expect(heading).toHaveText(assessment.title);
    expect(await heading.evaluate((node) => node.tagName)).toBe("H2");
    // The heading sits outside the disclosure, so it stays in the outline while collapsed.
    expect(await details(page).locator(`[id="${headingId}"]`).count()).toBe(0);
    expect(await isOpen(page)).toBe(false);
    await expect(summary(page)).toHaveText("Take the self-assessment");
    await expect(page.locator("[data-assessment-form]")).toBeHidden();
    // Reading order is the keyboard order: the post link comes before the assessment's button.
    const before = await postLink.evaluate((node, selector) => Boolean(node.compareDocumentPosition(document.querySelector(selector)!) & Node.DOCUMENT_POSITION_FOLLOWING), "[data-assessment] summary");
    expect(before).toBe(true);
  });

  test("no header or footer link points at it (A6)", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(`header a[href="${PATH}"], footer a[href="${PATH}"]`)).toHaveCount(0);
    await page.goto(PATH);
    await expect(page.locator(`header a[href="${PATH}"], footer a[href="${PATH}"]`)).toHaveCount(0);
  });

  test("the button opens and closes the block with Enter and Space and shows the form", async ({ page }) => {
    await page.goto(PATH);
    await ready(page);
    await summary(page).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(page)).toBe(true);
    await expect(page.locator("[data-assessment-form]")).toBeVisible();
    await expect(statement(page, 0, 0)).toBeVisible();
    await page.keyboard.press("Space");
    await expect.poll(() => isOpen(page)).toBe(false);
  });

  test("an in-page link to something inside the block opens it", async ({ page }) => {
    await page.goto(PATH);
    await ready(page);
    const target = await details(page).locator("[data-assessment-content]").getAttribute("id");
    await page.evaluate((id) => {
      location.hash = id!;
    }, target);
    await expect.poll(() => isOpen(page)).toBe(true);
  });

  test("a result link made on a post address, as before the move, shows no result and no assessment (A7, FR-020)", async ({ page }) => {
    await page.goto(`/writing/text-only/#${encodeResult({ version: VERSION, date: "2026-09-01", sums: EARLIER_SUMS })}`);
    await expect(page.locator("[data-post-body]")).toBeVisible();
    await expect(page.locator("[data-assessment]")).toHaveCount(0);
    await expect(page.getByText("Earlier result from")).toHaveCount(0);
  });
});

// Slice 11 (T013; contracts SA3, SA4; spec FR-014 to FR-016): the page and its island are drawn from the data module, and a
// result link made before the move still opens, because the statement set's version is the same word for word.
test.describe("the assessment from the data module (SA3, SA4)", () => {
  test("SA3 the page shows the module's title, introduction, scale, five shifts, fifteen statements and its link to the post", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("heading", { level: 2, name: assessment.title })).toBeVisible();
    await expect(page.locator("[data-assessment]")).toContainText(oneLine(assessment.intro));
    expect(assessment.scale).toHaveLength(5);
    for (const label of assessment.scale) await expect(page.getByLabel(label, { exact: true }).first()).toBeAttached();
    expect(SHIFTS).toHaveLength(5);
    await expect(page.locator("[data-statement]")).toHaveCount(STATEMENT_COUNT);
    for (const shift of SHIFTS) {
      for (const text of shift.statements) await expect(page.locator("[data-assessment]")).toContainText(oneLine(text));
    }
    await expect(page.locator("main").getByRole("link", { name: "Read the Wayfinder post" })).toHaveAttribute("href", assessment.post);
  });

  test("SA4 the statement set's version is ec56a808, an old result link with it opens as an earlier result, and answering all fifteen gives today's result and printable sheet", async ({ page }) => {
    expect(VERSION).toBe("ec56a808");
    await page.goto("about:blank");
    await page.goto(`${PATH}#${encodeResult({ version: "ec56a808", date: "2026-09-01", sums: EARLIER_SUMS })}`);
    await ready(page);
    await expect(earlier(page)).toContainText("Earlier result from");
    await expect(earlier(page)).not.toContainText("made with an earlier set of questions");
    await answer(page, MIXED);
    await show(page);
    await expect(page.locator("[data-assessment-results] [data-summary-line]")).toHaveCount(5);
    await expect(page.locator("body > [data-assessment-focus-sheet]")).toHaveCount(1);
  });
});

test.describe("answering and results", () => {
  test("showing results with nothing answered shows an error summary and moves focus to the first gap (U3)", async ({ page }) => {
    await open(page);
    await show(page);
    const errors = page.locator("[data-assessment-errors]");
    await expect(errors).toBeVisible();
    await expect(errors).toContainText(`${STATEMENT_COUNT} statements need an answer`);
    await expect(errors.getByRole("link")).toHaveCount(STATEMENT_COUNT);
    await expect(page.locator("[data-assessment-results]")).toBeHidden();
    await expect(page.locator('[data-statement][aria-invalid="true"]')).toHaveCount(STATEMENT_COUNT);
    await expect(page.locator("[data-assessment-status]")).toContainText(String(STATEMENT_COUNT));
    await expect(statement(page, 0, 0).getByRole("radio").first()).toBeFocused();
    // Answering one clears its own error and the count falls.
    await statement(page, 0, 0).getByLabel(assessment.scale[2]!, { exact: true }).check();
    await expect(statement(page, 0, 0)).not.toHaveAttribute("aria-invalid", "true");
    await show(page);
    await expect(errors).toContainText(`${STATEMENT_COUNT - 1} statements need an answer`);
    await expect(statement(page, 0, 1).getByRole("radio").first()).toBeFocused();
  });

  test("complete answers show one chart row and one summary line per shift, announced, after the button (U4, U5)", async ({ page }) => {
    await open(page);
    await answer(page, MIXED);
    await show(page);
    const results = page.locator("[data-assessment-results]");
    await expect(results).toBeVisible();
    await expect(page.locator("[data-assessment-errors]")).toBeHidden();
    const lines = results.locator("[data-summary-line]");
    await expect(lines).toHaveCount(SHIFTS.length);
    await expect(results.locator("[data-chart-row]")).toHaveCount(SHIFTS.length);
    for (let s = 0; s < SHIFTS.length; s++) {
      await expect(lines.nth(s)).toContainText(`${SHIFTS[s]!.name}: ${mean(MIXED[s]!).toFixed(1)} of 5`);
    }
    // The chart is a picture with a text alternative: the list below says the same in words.
    await expect(results.locator("[data-assessment-chart]")).toHaveAttribute("role", "img");
    await expect(results.locator("[data-assessment-chart]")).toHaveAttribute("aria-label", /list below gives the same information in words/);
    await expect(page.locator("[data-assessment-status]")).toContainText("Your results are ready below.");
    await expect(page.locator("[data-assessment-show]")).toBeFocused();
    const followsButton = await page.evaluate(() =>
      Boolean(document.querySelector("[data-assessment-show]")!.compareDocumentPosition(document.querySelector("[data-assessment-results]")!) & Node.DOCUMENT_POSITION_FOLLOWING),
    );
    expect(followsButton).toBe(true);
    // Changing an answer and showing again updates, and says so.
    for (let i = 0; i < 3; i++) await statement(page, 0, i).getByLabel(assessment.scale[4]!, { exact: true }).check();
    await show(page);
    await expect(lines.first()).toContainText("5.0 of 5");
    await expect(page.locator("[data-assessment-status]")).toContainText("Your results are updated.");
  });

  test("a keyboard alone completes the form and shows the results", async ({ page }) => {
    await open(page);
    await statement(page, 0, 0).getByRole("radio").first().focus();
    for (let s = 0; s < SHIFTS.length; s++) {
      for (let i = 0; i < 3; i++) {
        // Arrow keys move through the group and check as they go: two presses reach "Often".
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowRight");
        await expect(statement(page, s, i).getByLabel(assessment.scale[2]!, { exact: true })).toBeChecked();
        await page.keyboard.press("Tab");
      }
    }
    await expect(page.locator("[data-assessment-show]")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-assessment-results]")).toBeVisible();
    await expect(page.locator("[data-summary-line]")).toHaveCount(SHIFTS.length);
  });

  test("the mindsets to develop show weakest first with one link to the post and none to a section (FR-019a, A3)", async ({ page }) => {
    await open(page);
    await answer(page, WEAKEST);
    await show(page);
    const results = page.locator("[data-assessment-results]");
    await expect(results).toContainText("Mindsets to develop");
    const items = results.locator("[data-low-shift]");
    await expect(items).toHaveCount(WEAKEST_ORDER.length);
    for (const [n, s] of WEAKEST_ORDER.entries()) {
      const shift = SHIFTS[s]!;
      await expect(items.nth(n)).toContainText(`${shift.name}: ${mean(WEAKEST[s]!).toFixed(1)} of 5`);
      await expect(items.nth(n)).toContainText(`${oneLine(shift.from)} → ${oneLine(shift.to)}`);
      await expect(items.nth(n)).toContainText(oneLine(shift.practicalApplication));
    }
    await expect(results).not.toContainText("None of your scores is below the middle.");
    const postLinks = results.getByRole("link", { name: "Read the Wayfinder post" });
    await expect(postLinks).toHaveCount(1);
    await expect(postLinks).toHaveAttribute("href", assessment.post);
    await expect(results.locator("a[href^='#']")).toHaveCount(0);
    await expect(results.getByRole("link", { name: /^Read (?!the Wayfinder post)/ })).toHaveCount(0);
  });

  test("with no low shift the message and the next shift to practise show", async ({ page }) => {
    await open(page);
    const values = ALL(4);
    values[2] = [3, 3, 3];
    values[4] = [3, 3, 3];
    values[1] = [3, 3, 4];
    await answer(page, values);
    await show(page);
    const results = page.locator("[data-assessment-results]");
    await expect(results).toContainText("None of your scores is below the middle.");
    await expect(results).toContainText(`Next to practise: ${SHIFTS[2]!.name}`);
    await expect(results.locator("[data-low-shift]")).toHaveCount(1);
    await expect(results.getByRole("link", { name: "Read the Wayfinder post" })).toHaveCount(1);
  });

  test("answering and showing results cause no network request and no policy violation (U15, U19, FR-016)", async ({ page }) => {
    await recordCspViolations(page);
    await open(page);
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await show(page);
    await answer(page, MIXED);
    await show(page);
    await expect(page.locator("[data-assessment-results]")).toBeVisible();
    expect(requests).toEqual([]);
    expect(await page.locator("[data-assessment] [style]").count()).toBe(0);
    expect(await cspViolations(page)).toEqual([]);
  });
});

test.describe("the result link (US4, FR-020)", () => {
  test("shows as text pointing at the assessment page, copies, and opens in a new window with the same result", async ({ page, context, browserName }) => {
    if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await answer(page, MIXED);
    await show(page);
    const text = (await page.locator("[data-results-link]").innerText()).trim();
    expect(text).toBe(page.url());
    expect(new URL(text).pathname).toBe(PATH);
    await expect(page.locator("[data-results-link-note]")).toContainText(/anyone with the link/i);
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.locator("[data-assessment-status]")).toContainText("Link copied.");
    const copied = browserName === "chromium" ? await page.evaluate(() => navigator.clipboard.readText()) : text;
    expect(copied).toBe(text);
    const second = await context.newPage();
    await second.goto(copied);
    await expect(second.locator("[data-assessment]")).toHaveAttribute("data-assessment-ready", "true");
    const shown = second.locator("[data-assessment-earlier]");
    await expect(shown).toBeVisible();
    for (let s = 0; s < SHIFTS.length; s++) {
      await expect(shown.locator("[data-summary-line]").nth(s)).toContainText(`${SHIFTS[s]!.name}: ${mean(MIXED[s]!).toFixed(1)} of 5`);
    }
    await expect(second.getByRole("link", { name: "Read the Wayfinder post" })).toHaveCount(1);
  });

  test("showing results writes the new result into the address without adding a history entry (L5)", async ({ page }) => {
    await open(page);
    const length = await page.evaluate(() => history.length);
    await answer(page, MIXED);
    await show(page);
    expect(new URL(page.url()).hash).toMatch(/^#result=[0-9a-f]{8}\.\d{8}\.6-9-12-7-15$/);
    await answer(page, ALL(1));
    await show(page);
    expect(new URL(page.url()).hash).toMatch(/\.3-3-3-3-3$/);
    expect(await page.evaluate(() => history.length)).toBe(length);
  });

  test("an earlier result shows at once with its date, opens the block and loads the module without scrolling (L1, U16)", async ({ page }) => {
    const scripts: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "script") scripts.push(request.url());
    });
    await page.goto(linkFor());
    await ready(page);
    expect(await isOpen(page), "a results link opens the block").toBe(true);
    await expect(earlier(page)).toContainText("Earlier result from");
    await expect(earlier(page)).toContainText("2026");
    await expect(earlier(page)).not.toContainText("made with an earlier set of questions");
    await expect(earlier(page).locator("[data-summary-line]")).toHaveCount(SHIFTS.length);
    await expect(page.locator("[data-assessment-results]")).toBeHidden();
    await expect(page.locator("[data-statement] input:checked")).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(scripts.some((url) => url.includes("client"))).toBe(true);
  });

  test("a retake of the same questions shows both markers, a legend and the change per shift; other questions show separately (L1, L2, U12, U13)", async ({ page }) => {
    await openLink(page);
    await answer(page, ALL(3));
    await show(page);
    const results = page.locator("[data-assessment-results]");
    await expect(results.locator("[data-chart-legend]")).toContainText("Earlier");
    const rows = results.locator("[data-chart-row]");
    const lines = results.locator("[data-summary-line]");
    // Earlier sums 6, 9, 12, 7, 15 against a retake of 9 each.
    const change = ["up 1.0", "no change", "down 1.0", "up 0.7", "down 2.0"];
    for (let s = 0; s < SHIFTS.length; s++) {
      await expect(rows.nth(s).locator('circle[data-marker="new"]')).toHaveCount(1);
      await expect(rows.nth(s).locator('polygon[data-marker="earlier"]')).toHaveCount(1);
      await expect(lines.nth(s)).toContainText(change[s]!);
    }
    await openLink(page, linkFor(OTHER_VERSION));
    await expect(earlier(page)).toContainText("made with an earlier set of questions");
    await answer(page, ALL(3));
    await show(page);
    await expect(results).toBeVisible();
    await expect(earlier(page)).toBeVisible();
    await expect(results.locator("[data-chart-legend]")).toHaveCount(0);
    await expect(results.locator('polygon[data-marker="earlier"]')).toHaveCount(0);
  });

  test("a link that cannot be read says so and leaves the fragment (L3)", async ({ page }) => {
    const bad = `${PATH}#result=${VERSION}.20260901.6-9-12-7-16`;
    await openLink(page, bad);
    await expect(page.locator("[data-assessment-status]")).toHaveText("This results link could not be read.");
    await expect(earlier(page)).toBeHidden();
    expect(new URL(page.url()).hash).toBe(new URL(bad, "http://x").hash);
  });

  test("Clear my answers removes answers, results, the earlier result, the focus sheet and the fragment, and focuses the first radio (L6, U14)", async ({ page }) => {
    await openLink(page);
    await answer(page, MIXED);
    await show(page);
    await expect(page.locator("body > [data-assessment-focus-sheet]")).toHaveCount(1);
    await page.getByRole("button", { name: "Clear my answers" }).click();
    await expect(page.locator("[data-assessment-status]")).toHaveText("Your answers have been cleared.");
    await expect(statement(page, 0, 0).getByRole("radio").first()).toBeFocused();
    await expect(page.locator("[data-statement] input:checked")).toHaveCount(0);
    await expect(page.locator("[data-assessment-results]")).toBeHidden();
    await expect(earlier(page)).toBeHidden();
    await expect(page.locator("body > [data-assessment-focus-sheet]")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-assessment-focus", "");
    expect(new URL(page.url()).hash).toBe("");
    // Clearing after errors hides the errors too.
    await show(page);
    await page.getByRole("button", { name: "Clear my answers" }).click();
    await expect(page.locator("[data-assessment-errors]")).toBeHidden();
    await expect(page.locator('[data-statement][aria-invalid="true"]')).toHaveCount(0);
  });

  test("a journey through a result link makes no request carrying the result and writes nothing (L7, U15, SC-004)", async ({ page, context }) => {
    const fragment = encodeResult({ version: VERSION, date: "2026-09-01", sums: EARLIER_SUMS });
    const everything: { url: string; headers: string; body: string }[] = [];
    const pending: Promise<void>[] = [];
    context.on("request", (request) => {
      pending.push(request.allHeaders().then((headers) => void everything.push({ url: request.url(), headers: JSON.stringify(headers), body: request.postData() ?? "" })));
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await page.addInitScript(() => {
      window.print = () => {};
    });
    await page.goto(`${PATH}#${fragment}`);
    await ready(page);
    await page.waitForLoadState("networkidle");
    await Promise.all(pending);
    const storage = () =>
      page.evaluate(async () => ({
        local: JSON.stringify({ ...localStorage }),
        session: JSON.stringify({ ...sessionStorage }),
        databases: (await indexedDB.databases()).map((db) => db.name),
        caches: await caches.keys(),
        state: JSON.stringify(history.state),
      }));
    const cookiesBefore = await context.cookies();
    const storageBefore = await storage();
    const afterLoad = everything.length;
    await answer(page, MIXED);
    await show(page);
    await page.getByRole("button", { name: "Copy link" }).click();
    await page.getByRole("button", { name: "Print my focus areas" }).click();
    await page.getByRole("button", { name: "Clear my answers" }).click();
    await page.waitForTimeout(500);
    await Promise.all(pending);
    expect(everything.slice(afterLoad), "requests after load").toEqual([]);
    for (const request of everything) {
      const haystack = `${request.url}\n${request.headers}\n${request.body}`;
      expect(haystack, request.url).not.toContain("result=");
      expect(haystack, request.url).not.toContain("6-9-12-7-15");
    }
    expect(await context.cookies()).toEqual(cookiesBefore);
    expect(await storage()).toEqual(storageBefore);
  });
});

test.describe("print my focus areas (US3, FR-019a, A4)", () => {
  const sheet = (page: Page) => page.locator("body > [data-assessment-focus-sheet]");

  test("the button calls window.print, and in print media only the sheet shows, with the post's address and no section address", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => {
        (window as unknown as { printed: number }).printed++;
      };
    });
    await open(page);
    await expect(page.locator("[data-assessment-print]")).toHaveCount(0);
    await answer(page, WEAKEST);
    await show(page);
    await expect(sheet(page)).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("data-assessment-focus", "");
    await page.getByRole("button", { name: "Print my focus areas" }).click();
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);

    const resultsUrl = page.url();
    await page.emulateMedia({ media: "print" });
    await expect(sheet(page)).toBeVisible();
    for (const hidden of ["header", "footer", "main", "article"]) {
      for (const node of await page.locator(hidden).all()) await expect(node).toBeHidden();
    }
    const text = oneLine(await sheet(page).innerText());
    const marks = [assessment.title, "Mindsets to develop", ...WEAKEST_ORDER.map((s) => `${SHIFTS[s]!.name}: `), "Read the Wayfinder post", "Results link"];
    let at = -1;
    for (const mark of marks) {
      const next = text.indexOf(mark, at + 1);
      expect(next, `${mark} after position ${at}`).toBeGreaterThan(at);
      at = next;
    }
    expect(text).toMatch(/\b20\d\d\b/);
    const items = sheet(page).locator("[data-focus-item]");
    await expect(items).toHaveCount(WEAKEST_ORDER.length);
    for (const [n, s] of WEAKEST_ORDER.entries()) {
      const shift = SHIFTS[s]!;
      await expect(items.nth(n)).toContainText(`${shift.name}: ${mean(WEAKEST[s]!).toFixed(1)} of 5`);
      await expect(items.nth(n)).toContainText(oneLine(shift.practicalApplication));
    }
    // The post's address, once, and no address with a fragment other than the results link.
    const origin = new URL(resultsUrl).origin;
    await expect(sheet(page).locator("[data-focus-post]")).toHaveText(`Read the Wayfinder post: ${origin}${assessment.post}`);
    expect(text.match(/#(?!result=)\S+/g) ?? []).toEqual([]);
    for (const [s, shift] of SHIFTS.entries()) if (!WEAKEST_ORDER.includes(s)) expect(text).not.toContain(`${shift.name}:`);
    await expect(sheet(page).locator("[data-focus-link]")).toHaveText(`Results link: ${resultsUrl}`);
  });

  test("the focus areas print on at most two pages with every mindset low (U9, SC-003)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "page.pdf is Chromium only");
    await open(page);
    await answer(page, ALL(1));
    await show(page);
    const pdf = await page.pdf({ format: "A4" });
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBeGreaterThan(0);
    expect(pages).toBeLessThanOrEqual(2);
  });

  test("without results the print holds the statement list and no form controls, even while collapsed (FR-011)", async ({ page }) => {
    await page.goto(PATH);
    await ready(page);
    expect(await isOpen(page)).toBe(false);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("[data-assessment-nojs]")).toBeVisible();
    await expect(page.locator("[data-assessment-app]")).toBeHidden();
    await expect(page.locator("[data-assessment-nojs] li")).toHaveCount(STATEMENT_COUNT);
    await expect(page.locator("[data-assessment] input:visible, [data-assessment] button:visible, [data-assessment] summary:visible")).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
  });
});

/** Text-spacing overrides of WCAG 1.4.12. */
const TEXT_SPACING = "*{line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important}p{margin-bottom:2em !important}";

async function expectContained(page: Page, scope: Locator) {
  const overflow = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
  // No descendant of the block pokes out past the block's own edges.
  const poking = await scope.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return [...element.querySelectorAll("*")]
      .filter((child) => {
        const rect = child.getBoundingClientRect();
        return rect.width > 0 && (rect.right > box.right + 1 || rect.left < box.left - 1);
      })
      .map((child) => child.tagName.toLowerCase() + (child.getAttribute("data-chart-row") === null ? "" : "[chart-row]"));
  });
  expect(poking).toEqual([]);
}

/** The three squeezed conditions the layout checks run under. */
const LAYOUTS = [
  ["320 px wide", async (page: Page) => page.setViewportSize({ width: 320, height: 700 })],
  ["200% zoom", async (page: Page) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = "2"; }));
  }],
  ["the text-spacing overrides at 320 px", async (page: Page) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addInitScript((css) => document.addEventListener("DOMContentLoaded", () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }), TEXT_SPACING);
  }],
] as const;

test.describe("layout (U17, U21, FR-018)", () => {
  // The checks add a stylesheet, which the page policy would refuse, so they run without it.
  test.describe("squeezed", () => {
    test.use({ bypassCSP: true });
    for (const [name, setup] of LAYOUTS) {
      test(`the form, errors, results and a comparison fit ${name} without sideways scroll or clipping`, async ({ page }) => {
        await setup(page);
        await open(page);
        await expectContained(page, root(page));
        await show(page);
        await expect(page.locator("[data-assessment-errors]")).toBeVisible();
        await expectContained(page, root(page));
        await answer(page, MIXED);
        await show(page);
        await expect(page.locator("[data-assessment-results]")).toBeVisible();
        await expectContained(page, root(page));
        await page.goto("about:blank");
        await page.goto(linkFor());
        await ready(page);
        await answer(page, ALL(3));
        await show(page);
        await expect(page.locator("[data-chart-legend]")).toBeVisible();
        await expectContained(page, root(page));
      });
    }
  });

  // FR-018a (specs/037; slice 8 FR-019): no layout shift counts toward CLS before the reader's first input, with or
  // without a result link. The block sits in the first screen of its own page, so the footer can be inside the window.
  // On a result link a pre-paint script (src/scripts/assessment-link-init.js) marks the page before the block is parsed:
  // the block then reserves a window's height, so the footer starts below the window, and its content stays invisible
  // while it opens and the earlier result is drawn. The loader releases both once the module has drawn; the content is
  // then taller than the reservation, so nothing moves. "Slow scripts" holds every script back, so the browser
  // always paints before the block opens and before the result is drawn: without it the check depends on timing.
  async function recordShifts(page: Page) {
    await page.addInitScript(() => {
      const w = window as unknown as { __shifted: string[] };
      w.__shifted = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { hadRecentInput: boolean; sources: { node: Node | null }[] }[]) {
          if (entry.hadRecentInput) continue;
          for (const { node } of entry.sources) w.__shifted.push(node ? ((node as Element).tagName ?? node.nodeName) : "?");
          if (!entry.sources.length) w.__shifted.push("?");
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
  }
  const slowScripts = (page: Page) =>
    page.route(/\/_astro\/.*\.js$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.continue();
    });
  const shifted = (page: Page) => page.evaluate(() => (window as unknown as { __shifted: string[] }).__shifted);

  for (const width of [320, 390, 1280]) {
    for (const slow of [false, true]) {
      const when = slow ? " with slow scripts" : "";
      test(`no layout shift counts when a result link draws the earlier result at ${width} px${when} (FR-018a)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await recordShifts(page);
        if (slow) await slowScripts(page);
        await page.goto(linkFor());
        await ready(page);
        await expect(earlier(page)).toBeVisible();
        await expect(page.locator("[data-assessment-content]")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(300);
        expect(await shifted(page)).toEqual([]);
      });

      test(`no layout shift counts on the page without a result link at ${width} px${when} (FR-018a)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await recordShifts(page);
        if (slow) await slowScripts(page);
        await page.goto(PATH);
        await ready(page);
        expect(await isOpen(page)).toBe(false);
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(300);
        expect(await shifted(page)).toEqual([]);
      });
    }
  }
});

test.describe("without JavaScript (FR-019, U18)", () => {
  test.use({ javaScriptEnabled: false });

  test("the page reads in full: the statements are listed when the block is opened, with no control", async ({ page }) => {
    await page.goto(PATH);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Read the Wayfinder post" })).toHaveAttribute("href", assessment.post);
    const block = page.locator("[data-assessment]");
    // Collapsed behind its button; the native disclosure opens it without JavaScript.
    await expect(block.locator("[data-assessment-nojs]")).toBeHidden();
    await block.locator("details[data-assessment-details] > summary").click();
    await expect(block).toContainText("needs JavaScript");
    for (const shift of SHIFTS) {
      await expect(block.getByRole("heading", { name: shift.name })).toBeVisible();
      await expect(block.locator("[data-assessment-nojs] li", { hasText: shift.statements[0]! }).first()).toBeVisible();
    }
    await expect(block.locator("input:visible, button:visible, form:visible")).toHaveCount(0);
  });

  test("a result link shows no result (FR-019)", async ({ page }) => {
    await page.goto(linkFor());
    await expect(page.locator("[data-assessment-earlier]")).toBeHidden();
    await expect(page.locator("[data-assessment-results]")).toBeHidden();
    await expect(page.getByText("Earlier result from")).toHaveCount(0);
    await expect(page.locator("[data-assessment] input:visible, [data-assessment] button:visible")).toHaveCount(0);
  });

  test("print holds all fifteen statements and no control", async ({ page }) => {
    await page.goto(PATH);
    await page.emulateMedia({ media: "print" });
    const block = page.locator("[data-assessment]");
    const statements = block.locator("[data-assessment-nojs] li");
    await expect(statements).toHaveCount(STATEMENT_COUNT);
    for (const li of await statements.all()) await expect(li).toBeVisible();
    await expect(block.locator("input:visible, button:visible, form:visible, select:visible")).toHaveCount(0);
  });
});

// Ported from tests/build/assessment-scripts.test.ts (slice 9, T058, FR-024). The assessment page is drawn on request
// since Phase 6 (T049), so no built page holds it and the build test could not read one. The same three rows now read the
// served pages: no cookies, on the seeded server. Reason for the browser-free layer here: only a served response shows
// what each page references and the policy it carries on the wire.
test.describe("assessment assets (A5, FR-008, SC-005)", () => {
  const MARKER = "data-assessment";
  const urlsOf = (html: string) => [...new Set([...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="(\/_astro\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]!))];

  test("are referenced by the assessment page, which holds the form", async ({ request }) => {
    const html = await (await request.get(PATH)).text();
    expect(html).toContain(`${MARKER}-form`);
    let loader = false;
    for (const url of urlsOf(html).filter((item) => item.endsWith(".js"))) if ((await (await request.get(url)).text()).includes(MARKER)) loader = true;
    const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].some((m) => m[1]!.includes(MARKER));
    expect(loader || inline, "a script of this page carries the assessment loader").toBe(true);
  });

  test("are absent from every other page in the sitemap", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    const addresses = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname).filter((path) => path !== PATH);
    expect(addresses.length).toBeGreaterThan(20);
    const checked = new Map<string, boolean>();
    for (const address of addresses) {
      const html = await (await request.get(address)).text();
      expect(html, address).not.toContain(MARKER);
      for (const url of urlsOf(html)) {
        if (!checked.has(url)) checked.set(url, (await (await request.get(url)).text()).includes(`[${MARKER}`));
        expect(checked.get(url), `${address} loads ${url}`).toBe(false);
      }
    }
  });

  test("are covered by the page's policy: every inline script's hash is in its script-src, and no handler or style attribute (FR-008)", async ({ request }) => {
    const response = await request.get(PATH);
    const html = await response.text();
    const policies = (response.headers()["content-security-policy"] ?? "").split(/[,\n]/).map((part) => part.trim());
    const scriptSrc = policies.map((policy) => /script-src([^;]*)/.exec(policy)?.[1] ?? "").join(" ");
    expect(scriptSrc, "the page carries its policy").toMatch(/'sha256-/);
    const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
    expect(inlineScripts.length, "the page has an inline script to check, such as the theme script").toBeGreaterThan(0);
    for (const match of inlineScripts) {
      const hash = createHash("sha256").update(match[1]!).digest("base64");
      expect(scriptSrc, `inline script ${match[1]!.slice(0, 40)}`).toContain(`'sha256-${hash}'`);
    }
    expect(html).not.toMatch(/\son[a-z]+="/i);
    expect(html).not.toMatch(/<[a-z][^>]*\sstyle="/i);
  });
});
