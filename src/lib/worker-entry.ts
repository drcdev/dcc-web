// The one Worker entry (src/worker.ts builds it). A path under /api/ goes to the API router in
// worker/src (contact form, questions, and its JSON 404 for any other /api/ path); everything else
// goes to the site handler. `assets.run_worker_first` is ["/api/*"], so until a server-rendered page
// exists every non-API request is answered from the static assets and never reaches this code.
// No `scheduled` handler: the site has no crons.
//
// Keep this module free of site render code: an on-demand route that reaches the Markdown
// processor does not bundle under the adapter.

// Generic over the environment and context so this module needs neither the Workers runtime types
// nor the site's DOM ones: both the site's type check and `tsc -p worker` read it.
type Fetcher<Env, Ctx> = { fetch(request: Request, env: Env, ctx: Ctx): Response | Promise<Response> };

export function createWorkerEntry<Env, Ctx>({ api, site }: { api: Fetcher<Env, Ctx>; site: Fetcher<Env, Ctx> }) {
  return {
    async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
      const { pathname } = new URL(request.url);
      const target = pathname.startsWith("/api/") ? api : site;
      return target.fetch(request, env, ctx);
    },
  };
}
