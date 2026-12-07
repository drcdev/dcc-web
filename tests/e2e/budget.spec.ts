// Performance budget gate (successor of placeholder.budget.spec.ts). Each page
// template is measured on its own, with no averaging, on simulated mobile:
// Lighthouse's "slow 4G" network (150 ms RTT, 1.6 Mbps down, 750 kbps up) and
// 4x CPU slowdown at 390x844 (FR-027, SC-004; research R12).
//
// Carried forward from the placeholder: readable with JavaScript disabled, a
// robots meta tag rule (changed in slice 9, GI2), and lang="en".
// Deliberately dropped (superseded by the spec's budget; listed for the PR
// description, T097): "zero <script> elements", "CLS exactly 0" and
// "total under 30 KB". The total-transfer limit is 150 KB since feature 018 (self-hosted type).
import { test, expect, type Browser, type Page } from "@playwright/test";
import { FIXTURE_SITE, TEMPLATES } from "./templates.ts";
import { readAssessment } from "../helpers/content.ts";

const BUDGET = {
  lcpMs: 2500,
  cls: 0.1,
  longTaskMs: 200,
  jsBytes: 10 * 1024,
  // Raised from 100 KB for feature 018 (decision D3): the site now serves its own type, which
  // adds the two preloaded upright Inter files to every page. The other limits are unchanged.
  totalBytes: 150 * 1024,
};

interface Measurement {
  lcp: number | null;
  cls: number;
  longTaskMs: number;
  jsBytes: number;
  totalBytes: number;
}

async function measure(browser: Browser, path: string, interact?: (page: Page) => Promise<void>): Promise<Measurement> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  await page.addInitScript(() => {
    const w = window as unknown as { __budget: { lcp: number | null; cls: number; longTaskMs: number } };
    w.__budget = { lcp: null, cls: 0, longTaskMs: 0 };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) w.__budget.lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!entry.hadRecentInput) w.__budget.cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      // Blocking time beyond 50 ms per long task, as Lighthouse's TBT counts it.
      for (const entry of list.getEntries()) w.__budget.longTaskMs += Math.max(0, entry.duration - 50);
    }).observe({ type: "longtask", buffered: true });
  });

  const client = await context.newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await client.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const types = new Map<string, string>();
  let jsBytes = 0;
  let totalBytes = 0;
  client.on("Network.responseReceived", (event) => {
    types.set(event.requestId, event.type);
  });
  client.on("Network.loadingFinished", (event) => {
    totalBytes += event.encodedDataLength;
    if (types.get(event.requestId) === "Script") jsBytes += event.encodedDataLength;
  });

  await page.goto(path, { waitUntil: "load" });
  await page.waitForLoadState("networkidle");
  await interact?.(page);
  // LCP is finalised on the first input; a click on empty space ends LCP recording.
  await page.mouse.click(1, 1);
  await page.waitForTimeout(500);

  const vitals = await page.evaluate(
    () => (window as unknown as { __budget: { lcp: number | null; cls: number; longTaskMs: number } }).__budget,
  );
  await context.close();
  return { ...vitals, jsBytes, totalBytes };
}

// What this measures, and what it does not (slice 8, T085; FR-028, SC-006). Every post, listing, series, topic,
// home and About page in TEMPLATES is measured on the seeded fixture site (port 4322), one run each, with the
// profile above; `writing-all` is the 12-card listing (the fixture has 21 published posts). Slice 10 (T022, SC-006)
// adds the Projects page and the seeded story `/projects/every-part/` through the same list. The weights are
// those of the pages the post routes draw, with their scripts, styles and fonts.
// Slice 9 (T033, SC-005): TEMPLATES now holds the seeded fixture pages, so the fixture home, About, contact and a
// default page are measured by the same loop on 4322 with the same limits.
// NOT measured: the weight of resized pictures. The seeded pictures are small flat PNGs served from
// /fixture-media/ with no stored width or height, and `image.remotePatterns` allows only the site's own
// https hosts, so the image endpoint refuses them on 4322 and a picture draws at its stored size. The
// resized-picture weight is the production check on a cached page (quickstart), and the srcset and sizes the
// route asks for are unit and component tests (tests/component/post/PostHero.test.ts, PostCard.test.ts).

for (const template of TEMPLATES) {
  test.describe(`${template.name} template — page budget`, () => {
    test("meets LCP, CLS, long-task, JavaScript and total-transfer budgets on simulated mobile", async ({
      browser,
    }) => {
      const m = await measure(browser, template.path);
      test.info().annotations.push({ type: "budget", description: JSON.stringify(m) });
      expect(m.lcp, "LCP was recorded").not.toBeNull();
      expect(m.lcp!, "LCP (ms)").toBeLessThanOrEqual(BUDGET.lcpMs);
      expect(m.cls, "CLS").toBeLessThan(BUDGET.cls);
      expect(m.longTaskMs, "long-task time (ms)").toBeLessThanOrEqual(BUDGET.longTaskMs);
      expect(m.jsBytes, "JavaScript transferred (bytes)").toBeLessThanOrEqual(BUDGET.jsBytes);
      expect(m.totalBytes, "total transferred (bytes)").toBeLessThanOrEqual(BUDGET.totalBytes);
    });

    test("is readable with JavaScript disabled", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(template.path);
      expect((await page.locator("main").innerText()).trim().length).toBeGreaterThan(0);
      await context.close();
    });

    // Slice 9 (GI2, GI3): indexing is decided per request from the Worker's `SITE_ENVIRONMENT`, unset on this server,
    // so only the not-found page asks not to be indexed. This replaces "every page is noindex because a local build is
    // not a main build" (spec FR-010d until slice 9).
    test("asks not to be indexed only when it is the not-found page", async ({ page }) => {
      await page.goto(template.path);
      const robots = page.locator('meta[name="robots"]');
      if (template.name === "not-found") await expect(robots).toHaveAttribute("content", /noindex/);
      else await expect(robots).toHaveCount(0);
    });

    test('has lang="en" on <html>', async ({ page }) => {
      await page.goto(template.path);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    });
  });
}

// specs/037 FR-018b, SC-005 (slice 8 FR-019): the self-assessment page keeps the same budget at load and after
// the lazily loaded module has run (scroll to the block, answer, show the results). The page is built from
// the assessment file, on the seeded fixture site. The limits are not changed.
const ASSESSMENT_PAGE = `${FIXTURE_SITE}/interactive/wayfinder/`;
const assessment = readAssessment("wayfinder");
test.describe("the self-assessment page — page budget", () => {
  const check = (m: Measurement) => {
    expect(m.lcp, "LCP was recorded").not.toBeNull();
    expect(m.lcp!, "LCP (ms)").toBeLessThanOrEqual(BUDGET.lcpMs);
    expect(m.cls, "CLS").toBeLessThan(BUDGET.cls);
    expect(m.longTaskMs, "long-task time (ms)").toBeLessThanOrEqual(BUDGET.longTaskMs);
    expect(m.jsBytes, "JavaScript transferred (bytes)").toBeLessThanOrEqual(BUDGET.jsBytes);
    expect(m.totalBytes, "total transferred (bytes)").toBeLessThanOrEqual(BUDGET.totalBytes);
  };

  test("meets the budgets at load", async ({ browser }) => {
    const m = await measure(browser, ASSESSMENT_PAGE);
    test.info().annotations.push({ type: "budget", description: JSON.stringify(m) });
    check(m);
  });

  test("meets the budgets after scrolling to the block, answering and showing the results", async ({ browser }) => {
    const m = await measure(browser, ASSESSMENT_PAGE, async (page) => {
      const block = page.locator("[data-assessment]");
      await block.scrollIntoViewIfNeeded();
      await expect(block).toHaveAttribute("data-assessment-ready", "true", { timeout: 30_000 });
      await block.locator("details[data-assessment-details] > summary").click();
      for (let s = 0; s < assessment.shifts.length; s++) {
        for (let i = 0; i < 3; i++) {
          await page.locator(`[data-statement="${s}.${i}"]`).getByLabel(assessment.scale[2]!, { exact: true }).check();
        }
      }
      await page.locator("[data-assessment-show]").click();
      await expect(page.locator("[data-assessment-results]")).toBeVisible();
    });
    test.info().annotations.push({ type: "budget", description: JSON.stringify(m) });
    check(m);
  });
});
