// The one Worker entry (src/worker.ts builds it). A path under /api/ goes to the API router in
// worker/src (contact form, questions, and its JSON 404 for any other /api/ path); everything else
// goes to the site handler. `assets.run_worker_first` (wrangler.jsonc) names the API, the admin and
// every page drawn on request; every other address is answered from the static assets and never
// reaches this code.
// No `scheduled` handler: the site has no crons.
//
// Keep this module free of site render code: an on-demand route that reaches the Markdown
// processor does not bundle under the adapter.

// Generic over the environment and context so this module needs neither the Workers runtime types
// nor the site's DOM ones: both the site's type check and `tsc -p worker` read it.
type Fetcher<Env, Ctx> = { fetch(request: Request, env: Env, ctx: Ctx): Response | Promise<Response> };

type AssetsBinding = { fetch(request: Request): Response | Promise<Response> };

// The one address the questions API reads through ASSETS (worker/src/questions/handler.ts). It is a
// page drawn on request now, so no asset answers it.
const QUESTION_SOURCE = /^\/writing\/[^/]+\/question-source\.json$/;

export function createWorkerEntry<Env, Ctx>({ api, site }: { api: Fetcher<Env, Ctx>; site: Fetcher<Env, Ctx> }) {
  return {
    async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith("/api/")) return site.fetch(request, env, ctx);

      // The API gets an ASSETS stand-in (contracts/post-rendering.md Q4): the question source goes to the
      // site by an in-process call that carries nothing from the visitor (no cookie, credential, query
      // or preview token), and every other asset request goes to the real binding.
      const realAssets = (env as { ASSETS?: AssetsBinding }).ASSETS;
      const assets: AssetsBinding = {
        fetch(input) {
          const url = new URL(input.url);
          if (input.method === "GET" && QUESTION_SOURCE.test(url.pathname)) {
            return site.fetch(new Request(new URL(url.pathname, url.origin)), env, ctx);
          }
          return realAssets!.fetch(input);
        },
      };
      const apiEnv = Object.assign(Object.create(env as object), { ASSETS: assets }) as Env;

      // The API router does not pass through Astro, so the adapter's own `no-store` does not reach its
      // responses (contracts/public-routes.md C6). The copy keeps a response with immutable headers working.
      const response = await api.fetch(request, apiEnv, ctx);
      const marked = new Response(response.body, response);
      marked.headers.set("Cloudflare-CDN-Cache-Control", "no-store");
      return marked;
    },
  };
}
