import emdashWorker from "@emdash-cms/cloudflare/worker";
import apiWorker from "../worker/src/index.ts";
import { createWorkerEntry } from "./lib/worker-entry.ts";

// `/api/*` goes to the site's API router; everything else, including the admin under `/_emdash/`,
// goes to EmDash's Worker fetch, which runs the Astro site. Nothing else is exported: no Cron Trigger
// handler, plugin bridge or co-editing class (contracts/configuration.md E1).
export default createWorkerEntry({ api: apiWorker as never, site: { fetch: emdashWorker.fetch as never } });
