// The old `/writing/topics/drift/*` redirect: 301 to `/writing/drift/` plus the rest of the address as asked, trailing
// slash included (slice 9, FR-018, T060c; src/lib/topic-redirects.ts says why this is a route, not a config entry).
// The bare `/writing/topics/drift` is a static config redirect, which Astro ranks ahead of this route.
import type { APIRoute } from "astro";
import { answerTopicForward } from "../../../../lib/topic-redirects.ts";

export const prerender = false;

export const GET: APIRoute = (context) => answerTopicForward("drift", context);
