// Redirects as Astro `redirects` config (slice 9, FR-018; research R9; data-model.md section 4). One entry per
// source of the old public/_redirects with the slash pair collapsed, because `trailingSlash` is `ignore`.
// Astro's adapter emits them with status 301. The two old topic splat lines (`/writing/topics/<series>/*`) are not
// here: Astro fills a rest parameter without its trailing slash, where the old `:splat` kept it, so they are on-request
// routes (src/lib/topic-redirects.ts; T060c). tests/unit/site/redirects.test.ts holds this list to
// tests/fixtures/redirect-lines.ts, a copy of the old file, so it cannot drift. Plain data with no imports, so
// astro.config.mjs and the sitemap read the same list.
export const redirects: Record<string, string | { status: 301; destination: string }> = {
  "/convergence/2025/the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change": { status: 301, destination: "/writing/the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change/" },
  "/news/2025/starting-something-new": { status: 301, destination: "/writing/starting-something-new/" },
  "/drift/2025/self-contained-development-for-ghost-themes": { status: 301, destination: "/writing/self-contained-development-for-ghost-themes/" },
  "/drift/2025/building-focus-pocus-what-i-learned-about-ai-coding-and-integration": { status: 301, destination: "/writing/building-focus-pocus-what-i-learned-about-ai-coding-and-integration/" },
  "/drift": { status: 301, destination: "/writing/drift/" },
  "/convergence": { status: 301, destination: "/writing/convergence/" },
  "/news": { status: 301, destination: "/writing/" },
  "/contact-thank-you": { status: 301, destination: "/contact/" },
  "/cookie-policy": { status: 301, destination: "/privacy-policy/" },
  "/writing/topics/drift": { status: 301, destination: "/writing/drift/" },
  "/writing/topics/convergence": { status: 301, destination: "/writing/convergence/" },
  "/projects/tempo/privacy": { status: 301, destination: "/privacy/tempo/" },
};
