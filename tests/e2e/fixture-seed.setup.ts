import { expect, test as setup, type APIRequestContext } from "@playwright/test";

// Loads seed/fixtures.json (bundled into the fixture build) into the fixture server's empty local
// database through EmDash's own setup call. Content entries are applied in bounded batches, so the
// call is repeated until `seedComplete` is true. Every other Playwright project depends on this one.
const SETUP_URL = "http://localhost:4322/_emdash/api/setup";
const BLOCKS_URL = "http://localhost:4322/built-in-blocks/";
const MAX_CALLS = 30;

// The one media record fixture-post-11's unsized picture names; the seed cannot make it (issue #244).
const MEDIA_RECORD_URL = "http://localhost:4322/media-record/";

setup("seed the fixture server", async ({ request }) => {
  setup.setTimeout(240_000);
  let last = "";
  for (let call = 1; call <= MAX_CALLS; call++) {
    const response = await request.post(SETUP_URL, {
      data: { title: "dcc-web fixtures", includeContent: true },
      timeout: 120_000,
    });
    const body = await response.text();
    last = `${response.status()} ${body.slice(0, 500)}`;
    if (response.status() === 409) {
      // A reused local server that is already seeded: accept it only if the seeded page is there.
      const page = await request.get(BLOCKS_URL);
      expect(page.status(), `setup answered 409 but ${BLOCKS_URL} did not answer 200: ${last}`).toBe(200);
      await addMediaRecord(request);
      return;
    }
    expect(response.ok(), `setup call ${call} failed: ${last}`).toBe(true);
    let parsed: { data?: { seedComplete?: boolean }; seedComplete?: boolean } = {};
    try {
      parsed = JSON.parse(body);
    } catch {
      // Falls through to the failure below.
    }
    if ((parsed.data?.seedComplete ?? parsed.seedComplete) === true) {
      await addMediaRecord(request);
      return;
    }
  }
  throw new Error(`the fixture seed was not complete after ${MAX_CALLS} setup calls; last response: ${last}`);
});

async function addMediaRecord(request: APIRequestContext) {
  const response = await request.post(MEDIA_RECORD_URL);
  expect(response.ok(), `the fixture-only media-record route answered ${response.status()}`).toBe(true);
}
