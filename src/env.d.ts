// The page route records the page file it is rendering here, so a section
// component that finds a problem can name the file (contracts/build-errors.md).
declare namespace App {
  interface Locals {
    pageFile?: string;
    /** The Category terms the topic wording reads (src/lib/cms/topic-terms.ts). */
    topicTerms?: readonly import("./lib/cms/topics.ts").TopicTerm[];
  }
}

// The Worker's bindings as the on-request routes read them. Only what the site reads is named: the asset binding
// and the SITE_ENVIRONMENT variable (src/lib/site-environment.ts). The full list is in
// worker/worker-configuration.d.ts, which the site's type check does not read.
declare module "cloudflare:workers" {
  export const env: { ASSETS?: { fetch(request: Request): Promise<Response> }; SITE_ENVIRONMENT?: string };
}
