import { handle } from "@astrojs/cloudflare/handler";
import apiWorker from "../worker/src/index.ts";
import { createWorkerEntry } from "./lib/worker-entry.ts";

export default createWorkerEntry({ api: apiWorker as never, site: { fetch: handle } });
