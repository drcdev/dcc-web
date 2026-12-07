// A plain-data copy of every source line in public/_redirects, with its destination and status, made before
// slice 9 deletes that file (specs/055-pages-from-emdash, T006, FR-018, FR-021). Test data only: the redirect
// module test (tests/unit/site/redirects.test.ts), the seeded redirect rows and projects-seeded.spec.ts read
// this one list. `source` carries the line's own slash or no-slash form, and `*` stays a Cloudflare splat.
export interface RedirectLine {
  source: string;
  destination: string;
  status: number;
}

export const REDIRECT_LINES: readonly RedirectLine[] = [
  { source: "/convergence/2025/the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change", destination: "/writing/the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change/", status: 301 },
  { source: "/convergence/2025/the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change/", destination: "/writing/the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change/", status: 301 },
  { source: "/news/2025/starting-something-new", destination: "/writing/starting-something-new/", status: 301 },
  { source: "/news/2025/starting-something-new/", destination: "/writing/starting-something-new/", status: 301 },
  { source: "/drift/2025/self-contained-development-for-ghost-themes", destination: "/writing/self-contained-development-for-ghost-themes/", status: 301 },
  { source: "/drift/2025/self-contained-development-for-ghost-themes/", destination: "/writing/self-contained-development-for-ghost-themes/", status: 301 },
  { source: "/drift/2025/building-focus-pocus-what-i-learned-about-ai-coding-and-integration", destination: "/writing/building-focus-pocus-what-i-learned-about-ai-coding-and-integration/", status: 301 },
  { source: "/drift/2025/building-focus-pocus-what-i-learned-about-ai-coding-and-integration/", destination: "/writing/building-focus-pocus-what-i-learned-about-ai-coding-and-integration/", status: 301 },
  { source: "/drift", destination: "/writing/drift/", status: 301 },
  { source: "/drift/", destination: "/writing/drift/", status: 301 },
  { source: "/convergence", destination: "/writing/convergence/", status: 301 },
  { source: "/convergence/", destination: "/writing/convergence/", status: 301 },
  { source: "/news", destination: "/writing/", status: 301 },
  { source: "/news/", destination: "/writing/", status: 301 },
  { source: "/contact-thank-you", destination: "/contact/", status: 301 },
  { source: "/contact-thank-you/", destination: "/contact/", status: 301 },
  { source: "/cookie-policy", destination: "/privacy-policy/", status: 301 },
  { source: "/cookie-policy/", destination: "/privacy-policy/", status: 301 },
  { source: "/writing/topics/drift", destination: "/writing/drift/", status: 301 },
  { source: "/writing/topics/drift/*", destination: "/writing/drift/:splat", status: 301 },
  { source: "/writing/topics/convergence", destination: "/writing/convergence/", status: 301 },
  { source: "/writing/topics/convergence/*", destination: "/writing/convergence/:splat", status: 301 },
  { source: "/projects/tempo/privacy", destination: "/privacy/tempo/", status: 301 },
  { source: "/projects/tempo/privacy/", destination: "/privacy/tempo/", status: 301 },
];
