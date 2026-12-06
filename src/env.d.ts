// The page route records the page file it is rendering here, so a section
// component that finds a problem can name the file (contracts/build-errors.md).
declare namespace App {
  interface Locals {
    pageFile?: string;
    /** Read only by the three file-based story-part components, which Phase 7 deletes (slice 10, T046), and then this goes too. */
    project?: {
      slug: string;
      /** Repo-relative path of the project file, for error messages. */
      file: string;
      data: import("./lib/project-files.ts").ProjectEntry["data"];
      /** The checked Options table, parsed from the body by validateProjectStory. */
      comparison: import("./content/collections/project-rules.ts").OptionsComparison;
    };
  }
}

// The Worker's bindings as the on-request routes read them. Only the asset binding is named: the not-found
// answer (src/lib/cms/failure.ts) fetches the prerendered 404 page from it. The full list is in
// worker/worker-configuration.d.ts, which the site's type check does not read.
declare module "cloudflare:workers" {
  export const env: { ASSETS?: { fetch(request: Request): Promise<Response> } };
}
