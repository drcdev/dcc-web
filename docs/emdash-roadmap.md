# EmDash roadmap: moving content into a CMS and previews onto one Worker

**Status:** draft, written 2026-12-01. Don answered all fourteen decisions the same day, after a
review that rechecked each one against the repository and the EmDash, Astro and Cloudflare docs
(see "Answers and review findings"). Later that day Don added decision 15: a body holds standard
prose and EmDash's built-in blocks only, with no custom blocks and no renderers of the site's
own. It replaces the answers to decisions 3 and 11 and simplifies the post, project and
assessment work (see "Decision 15: what a body may contain"). The spike (slice 0, #214) ran the
same day on a scratch Worker that has since been deleted; its sixteen answers and the two
decisions Don made on them are under "Slice 0 results". Slice 1 (#215) amended the constitution
to 5.0.0 the same day, and slice 2 (#82) moved branch previews onto `dcc-web`. Slice 4 (#217) was built on 2026-12-02: the site builds with
the Cloudflare adapter and serves the same pages (its preview check is recorded in the pull
request). Slice 5 (#218) was built on 2026-12-02: EmDash is installed, Don has signed in to the
admin on a preview and on production, and the content model is written
(`docs/content-model.md`). Its results are under "Slice 5: EmDash installed". No
other slice has started. Apart from those changes, no code, configuration or
content of the site has been changed.

This page plans two changes that Don asked for together:

1. Move the site's content out of Markdown files in the repository and into
   [EmDash](https://docs.emdashcms.com), a CMS that runs inside the Astro site on Cloudflare.
2. Retire the separate `dcc-web-preview` Worker and serve branch previews from `dcc-web` with
   Cloudflare's Worker Previews, even though the `wrangler preview` command is still labelled
   open beta. This waives the "wait until it leaves beta" condition in issue #82.

The goal of both is a smaller codebase and an easier way to write. The plan lists the slices of
work, what the site may lose, how the tests and documentation shrink, and what the constitution
has to say before any of it can start.

Terms used below:

- **Slice:** one piece of work that ends in one merged pull request (or one decision) and leaves
  production working.
- **Portable Text:** the structured format EmDash stores rich text in. It replaces Markdown and
  MDX bodies.
- **Seed file:** a JSON file EmDash reads once, on the first request to an empty database, to
  create collections, fields and optional starting content.
- **Worker Previews:** per-branch deployments under the production Worker, each with its own URL,
  configured by a `previews` block in `wrangler.jsonc`.

## Summary

- **It can be done, and it is a rebuild of how the site is served.** The site is fully static
  today: no Astro adapter, and the Worker runs only for `/api/*`. EmDash needs server rendering,
  so the site gains the Cloudflare adapter, a content database (D1), a media bucket (R2), a
  session store (KV) and an admin UI at `/_emdash/admin`.
- **The constitution forbade it as written.** In 4.0.0, Principle VI said "There is no CMS and
  no database for public content", and Principle V said every public page is prerendered. A
  major amendment (4.0.0 to 5.0.0) was the first real slice, and it is made (slice 1).
- **The spike has run and the plan holds.** Of its sixteen questions, one failed (14), three
  passed in part (3, 5 and 6) and the rest passed, several with a setting or workaround that the
  later slices now carry. The budget, the strict CSP, Worker Previews with every binding, and
  Access in front of the admin and the previews all work. The failure that matters: with preview
  URLs on, every production version of a Worker is reachable on `workers.dev`, so slice 2 now
  turns on Access for previews at the same time (see "Slice 0 results").
- **Fourteen slices in six groups:** prove it (0), ground rules (1), one Worker (2 and 3), CMS
  foundation (4 to 7), move content (8 to 11) and clean up (12 and 13). Production works after
  every slice, and each content slice deletes the files, validators and tests it replaces.
- **Bodies are plain.** A body is rich text made of EmDash's built-in blocks, drawn by EmDash's
  own renderers (decision 15). No custom block, no plugin and no site renderer is built. A
  project story becomes a short form and one body, the self-assessment moves to its own page,
  and diagrams become uploaded pictures.
- **The largest losses** are build-time validation of content (about 30 rules), pull-request
  review and Git history for content, every component that can be placed in a body today,
  syntax highlighting and heading anchors, the checked shape and layout of a project story,
  zero-compute static serving, and CI checks that run on the real content. "Functionality that
  may be lost" lists 38 items with what replaces each.
- **Tests:** about 6,000 of 38,500 lines are deleted outright, about 5,200 are rewritten against
  seeded data, and the `build` Vitest project (20 real Astro builds per gate) is cut to one build.
  Decision 15 deletes about 1,200 lines of tests that the earlier plan mostly kept.
- **Cost:** the site stays on Workers Free (USD 0), by Don's decision after the spike. The spike
  measured an admin save at 37 to 56 ms of CPU and 46 to 47 D1 queries against Free's 10 ms and
  50 queries a request. Nothing was refused, and Don accepts the risk that a save or publish is.
  The fallback is Workers Paid (USD 5 a month, under the USD 13 ceiling).
- **All fifteen decisions are answered** (2026-12-01). "Decisions" lists the options and the
  answers. Three answers differ from the draft recommendation: 6 (plan), 7 (sign-in on previews)
  and 9 (the preview admin is used for testing). Decision 15 came after the other fourteen and
  replaces the answers to 3 (custom blocks) and 11 (diagrams). After the spike Don settled
  decision 6 (stay on Free) and moved Access on previews into slice 2.

## Where the site is today

Facts from reading the repository at `main` 553cb617. Dependency versions are as of `main`
895eb3ab, which updated them.

| Area | Today |
|---|---|
| Rendering | Astro 7.4.12 with `@astrojs/cloudflare` 14.4.9 and `output: "server"` (slice 4, built 2026-12-02), every route still prerendered. `wrangler.jsonc` serves `dist/client` as static assets and runs one Worker entry (`src/worker.ts`) only for `/api/*`, which it sends to the hand-written router (`worker/src/index.ts`). |
| Worker endpoints | `/api/contact` (Turnstile, then `send_email`; stores nothing) and `/api/questions` (Workers AI, cached in D1). No cron. |
| Content | 8 pages and 2 menu-only landing files, 5 posts (one is a draft sample), 6 project stories and a template, 7 career steps, 2 reading paths, 1 Now file, 1 self-assessment, 32 images under `src/content`. |
| Content rules | 8 collections with strict schemas, about 30 build-time validators, 13 components usable inside MDX bodies, and a Markdown parser that reads each project story's Options table. |
| Body rendering | The 13 body components are placed 24 times in 8 files. Posts also replace three Markdown elements with site components: code (`CodeBlock`, with Shiki colours, a caption and a copy button), tables (`ScrollTable`) and images (`PostImage`). A Markdown plugin wraps each project story's four parts in `ProjectPart` and draws its comparison with `OptionsTable`. |
| Environments | Two Workers. `dcc-web` serves production from `main`. `dcc-web-preview` builds every other branch at `<alias>-dcc-web-preview.drc-dev.workers.dev`, with its own D1 database and secret. |
| Databases | D1 `dcc-web` and `dcc-web-preview`, each holding only cached question sets and one usage-bucket row. No personal data. |
| Tests | 282 files, 38,553 lines. The last recorded gate ran about 2,570 Vitest cases, 132 Worker cases and about 1,400 Playwright tests. 156 visual baselines (78 per platform). |
| Headers and CSP | `public/_headers` for static assets; a per-page CSP `<meta>` with hashes and no `'unsafe-inline'`. |
| Budget | Per template on simulated slow 4G: LCP at most 2.5 s, CLS under 0.1, JS at most 10 KB, total at most 150 KB. |
| Authoring | Edit files on a branch (usually through the `/content` skill), open a pull request, check the branch preview, Don approves, CI gates the merge. |

Issue #82 used to describe a nightly clean-up and a contact database. Neither exists any more:
the cron array is empty and migration `0003` dropped the `messages` table. The single-Worker move
is smaller than the issue said. The issue was rewritten on 2026-12-01 as the issue for slice 2.

## What EmDash and Worker Previews are today

Checked on 2026-12-01 against the npm registry, the EmDash docs source, the Cloudflare docs and
the two projects' GitHub issues. "Sources and confidence" at the end says how.

**EmDash**

- Version 1.7.0, published 2026-12-01 (1.6.0 was 2026-11-22). Stable since 1.0.1 (2026-09-28),
  which states that breaking changes ship only in a new major version. MIT licence, led by
  Cloudflare staff, a minor release every one to two weeks, about 95 open issues.
- Supports Astro 6 and later, including Astro 7. Needs `@astrojs/cloudflare` and
  `output: "server"`. Individual routes may still opt into `prerender = true`. Static output is
  not supported (emdash#2947), and building pages from a remote database is not documented.
- Needs a D1 database, an R2 bucket, the `IMAGES` binding for image transforms, and the `SESSION`
  KV namespace the adapter adds. Durable Objects (co-editing) and Worker Loader (sandboxed
  plugins) are optional, and this plan uses neither.
- Bodies are Portable Text. Markdown and MDX cannot be stored. There is no Markdown importer,
  but the `emdash/client` package converts Markdown to Portable Text on write (headings, lists,
  links, code, tables, images; no footnotes, no custom blocks, raw HTML becomes plain text).
- **The content model lives in the database, not in code.** A seed file applies once to an empty
  database. Later changes are made in the admin UI or with `emdash schema` commands, per
  environment, and are not idempotent.
- Built in: drafts, scheduling, revisions, signed preview links, menus, taxonomies, redirects,
  sitemap, robots, SEO fields, full-text search, a REST API, a CLI and an MCP server.
- Not built in: RSS, custom singletons, server-side code highlighting, footnotes.
- **Built-in body blocks.** The editor offers headings, paragraphs, quotations, lists, links,
  images, videos, galleries, code blocks, tables, HTML blocks, iframes and reusable sections.
  `<PortableText>` from `emdash/ui` draws them all with EmDash's own components and styles. An
  image carries alt text, a caption, an alignment, a display size and a link. A code block
  carries a language and a file name, and is drawn with a `language-*` class, with no
  highlighting and no copy button. An HTML block is either sanitised and put into the page, or
  run in an isolated frame. A reusable section is a piece of starter text kept in a library and
  copied into an entry when inserted; it can be seeded.
- Built-in headings are drawn with no `id`. The built-in table, gallery and columns components
  write `style` attributes, and the image component does when its placeholder is on. This
  site's CSP blocks inline styles, so the spike checks them (question 6).
- Custom rich-text blocks need a plugin for the editor side and a site component for rendering.
  The docs show one block as about 75 lines inside a native plugin. A separate `blocks` field
  composes a page from typed blocks, each drawn by a site component. This plan uses neither
  (decision 15).
- Roles: Subscriber, Contributor, Author, Editor and Admin. There is no draft-only token scope,
  and a token never does more than its user's role allows. A Contributor creates and edits its
  own drafts and uploads media but cannot publish, and cannot edit an entry that is already
  published.
- Sign-in: passkeys by default, bound to one hostname, or a built-in Cloudflare Access mode
  (`access()` from `@emdash-cms/cloudflare`). With Access on it is the only method, EmDash checks
  the Access token itself, and the first person through becomes Admin.
- The MCP endpoint is on by default and is switched off with `mcp: false`.
- Taxonomy terms hold a label, slug, parent and description only. SVG uploads are off by default
  and can be allowed per image field.
- The only full export is a site package: a tar file with drafts, revisions and media, without
  user accounts. It needs an Admin-role token. There is no bulk Markdown export.
- EmDash's tables include unprefixed names such as `users`, `media`, `options` and `revisions`.
  Sharing a D1 database with an application's own tables is not documented.
- Open issue [emdash#4218](https://github.com/emdash-cms/emdash/issues/4218) reports ordinary
  requests using the whole 10 ms CPU allowance of the Workers Free plan. The maintainer measured
  an admin save at about 22 ms and wrote that editing goes over the limit in practice; the docs
  still say the Free plan works. The spike measures this site (decision 6).

**Worker Previews**

- Announced 2026-09-22. The docs carry no beta label, but Wrangler marks every `wrangler preview`
  command "open beta" (4.134.0 onward; the repository pins 4.164.0; current is 4.170.0).
  Minimum version 4.135.0.
- A top-level `previews` block declares what previews get. **Previews inherit no bindings, vars
  or secrets from production.** Every binding is repeated under `previews`, pointed at a
  preview-safe resource.
- **Isolation is not automatic.** All previews share whatever database, bucket and namespace the
  `previews` block names. That is the same isolation as today (one shared preview database),
  without the second Worker.
- Cron Triggers do not run in previews. Preview secrets are set with
  `wrangler preview base-config secret put`.
- URL: `<preview-name>-dcc-web.drc-dev.workers.dev`. Production has `workers_dev: false` and
  `preview_urls: false`; previews need `preview_urls: true` and one production deploy to apply it.
- Workers Builds runs `npx wrangler preview` for non-production branches by default and posts the
  URL as a pull-request comment. Nothing cleans up automatically when a pull request closes (the
  docs offer a GitHub Actions job, and `wrangler preview delete` exists). The least recently
  deployed preview is removed when a Worker reaches 100 previews (500 on Workers Paid). An
  existing Workers Builds connection keeps the old preview model until a one-time switch, which
  cannot be reversed.
- Open issue [workers-sdk#16775](https://github.com/cloudflare/workers-sdk/issues/16775):
  `wrangler preview` fails on Astro projects because the adapter's `SESSION` KV binding has no
  namespace id. The EmDash docs give the fix: create the namespace and declare its id under
  `previews`. The spike confirms this. The issue was still open at Wrangler 4.170.0, and its
  reporter says the adapter's `needsSessionKVBinding: false` flag does not help.
- Previews can also be served on a custom domain (`<preview-name>.preview.example.com`), for
  which Cloudflare creates the wildcard record and certificate. The docs say deeper hostnames
  "may need" Advanced Certificate Manager (USD 10 a month).
- Cloudflare Access can protect a single path only on a hostname in the zone. On `workers.dev`
  the documented option is "Previews only", which puts every page of every preview behind
  Access. A service token (two request headers) lets a program through. Cloudflare also says the
  Cache API is not available to a Worker fronted by Access.

## Target state

| Thing | Where it lives after the move |
|---|---|
| Templates, components, styles, Worker endpoints | Git, reviewed by pull request, as today |
| Posts, pages, project stories, career steps, reading paths, Now | EmDash (D1 `dcc-web-content`), edited in the admin UI |
| Images in content, project diagrams included | EmDash media library (R2 `dcc-web-media`), resized by the `IMAGES` binding |
| How a body is drawn | EmDash's built-in blocks through its own `<PortableText>`, styled by site CSS. No custom block and no site renderer (decision 15) |
| Content model (collections and fields) | The database, with a committed baseline: `seed/seed.json` plus the generated `.emdash/schema.json` and types, so a model change shows up as a diff in a pull request |
| Topic metadata, series images, blog settings | Git (`src/config/`), as today |
| Self-assessment definition and its own page | Git (see decisions 1 and 15) |
| Question cache and usage bucket | The existing D1 databases, unchanged |
| Branch previews | Worker Previews on `dcc-web`, sharing one preview content database, bucket and namespace. Once the CMS is installed, every preview page sits behind Cloudflare Access |

After the last slice, the content files and their collection configuration, the MDX integration, the two
Markdown plugins, the content validators, the file-based fixture builder, the `build` Vitest project
and the `dcc-web-preview` Worker no longer exist. Nor do the components that draw a body today:
the text and image section components, `CodeBlock`, `ScrollTable`, `PostImage`, the Shiki
plugin and theme, the project story's `ProjectPart`, `PartPicture` and `OptionsTable`,
`PracticalApplication`, and the diagram font script.

## Decisions

Each row is a choice the plan depends on, with the recommendation made when the plan was drafted.
Don answered all fourteen on 2026-12-01. "Answers and review findings" below the table records
each answer and what the review found. Where the two differ, the answer governs. Decision 15 was
added by Don after the other answers and has no draft recommendation; it replaces the answers to
decisions 3 and 11.

| # | Decision | Options | Recommendation and why |
|---|---|---|---|
| 1 | What moves into the CMS | (a) Everything authored. (b) Posts and pages only, with structured collections left as files. | **(a), except the self-assessment definition.** Reading paths and career steps point at posts; once posts leave the files, Astro can no longer check those links, so a half move keeps the cost of both systems. The assessment is a feature definition with a versioned result link, so it becomes a typed data module in the repository. |
| 2 | How public pages are rendered | (a) Server-rendered on request, served from the edge cache, purged on publish. (b) Prerendered at build, with a rebuild on every publish. | **(a).** It is EmDash's documented path, a publish is live at once, and preview links work. It uses Astro's route caching (added in Astro 7.0): a page sets `maxAge`, `swr` and tags, the first request renders it, later requests are "served straight from the CDN without invoking your server function", and a publish invalidates by tag. On Cloudflare this is `cacheCloudflare()` from `@astrojs/cloudflare/cache`, which the Astro docs still mark experimental. (b) keeps the static posture but needs a build that reads the production database (undocumented, and EmDash does not support static output) and has a history of bugs. Fall back to (b) only if the spike fails the performance budget. |
| 3 | Components inside bodies | (a) Fixed templates place the single-use widgets. (b) A site plugin defines every component as a custom block. | **(a) with at most three custom blocks.** `Now`, `StartHere`, `RecentWriting`, `CareerTimeline` and `ContactForm` are each used on one page, so the home, About and contact templates place them. Custom blocks only for what must sit mid-body: a side image, and the two Wayfinder blocks. The spike prices a custom block; if it is expensive, the Wayfinder post is restructured instead. |
| 4 | Review of content changes | (a) Don publishes; agents may only create and edit drafts. (b) Agents may publish. | **(a).** It keeps the intent of Principle III (a person approves every change) without a pull request. An agent gets a token with no publish scope. |
| 5 | Git history for content | (a) None; rely on EmDash revisions and backups. (b) A scheduled export committed to the repository. | **(a).** A mirror adds a pipeline, a stored token and a second source of truth, which is the complexity this work removes. Backups cover recovery (slice 7). Say so if history in Git matters more than that. |
| 6 | Workers Paid | (a) Move to Workers Paid (about USD 5 a month). (b) Stay on Free. | **(a).** Server rendering on Free risks CPU-limit errors (emdash#4218), and Paid extends D1 Time Travel from 7 to 30 days. Needs confirmation that current spend leaves room under the USD 13 ceiling. |
| 7 | Admin sign-in | (a) Cloudflare Access in front of `/_emdash/*`. (b) EmDash passkeys. | **(a) if the spike passes it, otherwise (b).** Access hides the admin and its API from the internet, works on any hostname (passkeys are bound to one), and closes the "first visitor to an empty preview becomes administrator" hole. It needs bypass rules for media and may complicate agent tokens, so the spike tests it. |
| 8 | Preview address | (a) `workers.dev` preview URLs. (b) A custom preview domain. | **(a).** Turn `preview_urls` back on and leave `workers_dev` off. Worker Previews can create the wildcard record and certificate for a custom preview domain, but the docs say deeper hostnames "may need" a paid certificate (USD 10 a month), so its cost is unknown. |
| 9 | Content shown on previews | (a) A copy of production content, refreshed by script when wanted. (b) Fixture content only. | **(a).** A preview check is useful only against real pages. The preview admin is not a supported place to edit; drafts are previewed on production with EmDash's signed preview links. |
| 10 | Databases | (a) A new D1 for content, existing D1 kept for the questions cache. (b) One shared D1. | **(a).** No data migration, no clash between EmDash's migrations and the site's own, and restoring content never rewinds the usage bucket. |
| 11 | Project diagrams | (a) SVG files stay in the repository. (b) Uploaded to the media library. | **(a).** The diagrams embed Inter glyph subsets made by `pnpm run fonts:diagrams` and are held to a 16 KB cap by tests. EmDash also leaves SVG uploads off by default, because an SVG can carry active content; they can be allowed per image field. A new diagram stays a pull request; photos go to the media library. |
| 12 | Topics | (a) An EmDash taxonomy for assignment, with colours and series flags kept in `src/config/topics.ts`. (b) All in code. | **(a).** Assigning a topic is writing; defining a series with a colour and a page is design. The taxonomy is EmDash's built-in Categories, not one named `topics` (Don, 2026-12-02). |
| 13 | Order of the two changes | (a) Worker Previews first, then the CMS. (b) CMS first. | **(a).** The preview move is small and independent. Doing it first means every CMS slice is reviewed on the new previews, and the CMS bindings are added to one Worker, once. |
| 14 | Agent access to content | (a) No agent token at first. (b) MCP or CLI token for drafting from day one. | **(a).** Start with the admin UI only and the MCP endpoint off. Add a draft-only token in slice 13 once the review rule (decision 4) is in the constitution. |
| 15 | What a body may contain | (a) Standard prose and EmDash's built-in blocks only, drawn by EmDash's own renderers. (b) Built-in blocks plus a few custom blocks and site renderers, as decision 3 was answered. | **(a), by Don's direction.** The priority is a smaller codebase. The loss of function is accepted, and custom functionality is revisited in a later update. |

### Answers and review findings

Don's answers of 2026-12-01. Bold marks where an answer differs from, or adds to, the draft
recommendation.

| # | Answer | What the review found |
|---|---|---|
| 1 | (a), everything except the assessment. | Both reading paths name posts and projects by slug, and one career step links the four real posts. EmDash has no single-entry collection, so Now is a collection in which "exactly one entry" is not enforced. |
| 2 | (a), server-rendered and cached. | Astro's docs still mark `cacheCloudflare()` experimental. EmDash does not support static output, so (b) is a weak fallback. The purge limit (5 a minute, burst 25, per account) is the same on Workers Paid, a limited purge fails silently and is not retried, and restoring a revision or changing media purges nothing. |
| 3 | (a), templates and at most three custom blocks. **Decision 15 replaces the second half: there are no custom blocks.** Templates still place the single-use widgets. | Counted: the home body is only `Now`, `StartHere` and `RecentWriting`; About has `CareerTimeline` between two prose sections and `SideImage` three times; the Wayfinder post has `PracticalApplication` five times and `SelfAssessment` once. So **About's body splits into two fields around the timeline**. `Lead` and `CallToAction` are used by the hidden Work with me page, so **that page is rewritten without them before #122**. |
| 4 | (a), only Don publishes. | This is done by role, not by token scope: an agent's user is a Contributor. A Contributor cannot edit a published entry, so **agents draft new entries only** and edits to live entries are Don's. emdash#4028 is still open. |
| 5 | (a), no mirror. | 98 of 1,348 commits touch `src/content`. A mirror would need an Admin-role token in a pipeline and would commit Portable Text JSON, since there is no Markdown export. |
| 6 | **Stay on Workers Free until the spike measures.** Move to Workers Paid before slice 5 only if an admin save or an uncached page goes over 10 ms of CPU. **After the spike (2026-12-01): stay on Free and accept the risk**, although the measurements are over that line. | The repository records recurring spend as USD 0 (every plan states $0 added, and `docs/setup.md` records Workers Free, chosen 2026-10-04), so USD 5 fits. The maintainer's measurement in emdash#4218 (a save at about 22 ms) suggests the spike will find Paid is needed. Paid does not raise the purge limit. The spike measured a save at 37 to 56 ms and 46 to 47 D1 queries; see "Slice 0 results". |
| 7 | (a), Access, **on production and on previews, and the preview admin must be usable** so that things such as model changes can be tested there. Production: an Access application on `/_emdash/*` with a bypass for media. Previews: every page behind Access ("Previews only"), and the CI crawl passes with an Access service token held as two GitHub secrets. | EmDash has a built-in Access mode. Path-only protection is documented for hostnames in the zone, not for `workers.dev` previews, and passkeys cannot serve previews because each has its own hostname. Previews stop being public. They probably cannot use the edge cache, so caching is tested in the spike and on production. |
| 8 | (a), `workers.dev`. | A custom preview domain is a documented option whose certificate cost is unknown. `docs/setup.md` says the API rate-limit rule covers everything only because production's `workers.dev` address and preview URLs are off (#89); slice 2 rewords that note. Preview API traffic is outside the rule, as it is on `dcc-web-preview` today, until previews go behind Access. The spike found that preview URLs also publish every production version on `workers.dev`, so Access for previews moved from slice 5 into slice 2 (Don, 2026-12-01). The alias limit grows from 47 to 55 characters. |
| 9 | (a), a copy of production in one preview database that all previews share. **The preview admin is a place to test**, not a place to write. | A model change tested for one branch shows on every open preview. Don runs `pnpm content:pull` when he chooses, never on a schedule, because a refresh wipes a test in progress. The site package brings production drafts with it and needs an Admin-role token on Don's machine. |
| 10 | (a), a separate content database. | EmDash's unprefixed table names, and its own migrations run on the first request, make sharing risky. That makes four databases, against a Free-plan limit of ten. |
| 11 | (a), diagrams stay in Git. **Decision 15 reverses this: diagrams are uploaded to the media library** and placed in the story's body like any other picture. | Six stories have one SVG diagram each, 9.7 to 10.7 KB against the 16 KB cap, and the story template has a seventh. Each already carries its Inter glyphs, so it can be uploaded as it is. The by-slug lookup is not built. |
| 12 | (a), a taxonomy for assignment, styling in code. | Terms cannot hold a colour or a flag, so this is the only way to assign topics in the CMS. A term with no entry in `src/config/topics.ts` shows as a free-form topic, which the site already supports. The typo check on controlled ids is lost. A term's slug is its URL. **On 2026-12-02 Don chose EmDash's built-in Categories and Tags over custom `topics` and `themes` taxonomies, to keep the model less custom.** Both are attached to posts and projects. Post topics go in Categories and project themes go in Tags. Nothing stops a post getting a tag or a project a category, so post pages read categories only and project pages read tags only. Public addresses such as `/writing/topics/...` do not change. |
| 13 | (a), previews first, **and slice 3 waits for slice 4.** | workers-sdk#16775 only bites once the adapter arrives, and the Workers Builds switch to Worker Previews cannot be reversed. So `dcc-web-preview` is kept until a preview works on `dcc-web` with the adapter. |
| 14 | (a), no agent token at first. | The config sets `mcp: false`, because the endpoint is on by default. **Don applies model changes to the preview database himself** during slices 8 to 11. The token considered in slice 13 is a Contributor's. |
| 15 | **(a), standard prose and built-in blocks only.** Don also answered four follow-up questions, set out below. | EmDash's built-in blocks cover images with captions, code with a file name, tables and sanitised HTML. They do not cover syntax highlighting, a copy button or heading ids. Three built-in components write `style` attributes, which this site's CSP blocks. |

### Decision 15: what a body may contain

Don's direction of 2026-12-01, given after the first fourteen answers: reduce the custom
components in page and post content, and rely on standard prose or EmDash's built-in components.
Projects are simplified in particular. The loss of function is accepted, custom functionality is
revisited in a later update, and the priority stays a smaller codebase.

The rule that follows: **a body is rich text made of EmDash's built-in blocks, drawn by EmDash's
own `<PortableText>` and styled by site CSS.** The site adds no custom block, no plugin and no
renderer of its own. A page template may still place a single-use widget beside a body, as
decision 3 was answered. One exception is allowed: if a built-in block fails the strict CSP or
the accessibility gate (spike question 6), that one block gets a site renderer, because those
gates outrank this decision.

Don's answers to the four follow-up questions:

| Question | Answer |
|---|---|
| How far are project stories simplified? | **One plain body.** A short form holds the settings, then one rich-text body holds the story. The four parts are ordinary headings, the comparison is an ordinary table, and pictures are ordinary images in the text. |
| Where do project diagrams live? | **In the media library**, uploaded like any other picture. This reverses the answer to decision 11. |
| What happens to the self-assessment? | **It moves to its own page**, a code route that the Wayfinder post links to in plain prose. |
| Which of the site's own renderers are kept? | **None.** EmDash draws code, tables, images and headings. |

What each body component becomes. The uses were counted in `src/content` on this branch.

| Today | Where it is used | After |
|---|---|---|
| `Now`, `StartHere`, `RecentWriting`, `CareerTimeline`, `ContactForm` | Once each, on the home, About and contact pages | Placed by the page's template, as decision 3 was answered. They are not body content. |
| `Figure` | 5 times in 3 posts, and once in the sample post | The built-in image block with its caption. |
| `SideImage` | 3 times, in About's Recognition section | An ordinary image followed by its text. The small tile beside the text is lost. |
| `Lead`, `CallToAction` | The hidden Work with me page | An ordinary paragraph and an ordinary link. |
| `WideImage`, `FullImage` | The sample post only | Dropped with the sample post. |
| `PracticalApplication` | 5 times in the Wayfinder post | Five ordinary paragraphs written into the post. The same text stays in the assessment data, and nothing keeps the two equal. |
| `SelfAssessment` | Once in the Wayfinder post | Its own page. |
| Code blocks drawn by `CodeBlock`, with Shiki colours, a caption and a copy button | 11 blocks in 2 posts, 10 of them captioned, and 4 in the sample post | The built-in code block. All ten captions are file names, so each becomes the block's file name. No highlighting and no copy button. |
| Tables drawn by `ScrollTable`, images drawn by `PostImage` | Posts | The built-in table and image blocks. |
| Heading ids | The assessment's five jump links to the shift headings, and one link in the sample post | None. Built-in headings have no ids. |
| `ProjectPart`, `PartPicture`, `OptionsTable` | All six project stories | One body (slice 10). |

With the files the plan already removed beside them (the parts plugin, the body check and the
section schemas), this takes out 22 source files of 1,054 lines and 16 test files of 1,188
lines. When custom functionality is revisited, EmDash documents two routes: a plugin block
inside rich text, or a `blocks` field drawn by site components.

## Slices

Sizes are relative: S is a day or less of pipeline time, M is a normal feature, L is several
sessions. "Pipeline" names the skill that would run it. Each slice has an issue, shown beside its
name; a session takes one slice and starts from that issue.

| # | Slice | Size | Pipeline | Depends on | Production after it |
|---|---|---|---|---|---|
| 0 | Spike: prove the risky parts (#214). **Done 2026-12-01**; see "Slice 0 results" | M | none (throwaway branch) | Decisions 2, 6, 7, 15 as hypotheses | Unchanged |
| 1 | Constitution 5.0.0 (#215). **Done 2026-12-01** | S | `speckit-constitution` | 0, all decisions | Unchanged |
| 2 | Worker Previews on `dcc-web` (#82). **Done 2026-12-01** | M | `/chore` | 0 | Unchanged; previews move |
| 3 | Retire `dcc-web-preview` (#216) | S | `/chore` plus Don in the dashboard | 2, 4 and a soak period | Unchanged |
| 4 | Server foundation: adapter, no CMS (#217). **Built 2026-12-02**; preview check recorded in the pull request | L | `/chore` | 1, 2 | Same pages, now built with the adapter |
| 5 | EmDash installed: model, admin, resources (#218). **Built 2026-12-02** (pull requests #233 and #234); results recorded under the slice | L | `/deliver` | 4 | Admin live; public pages unchanged |
| 6 | Fixture seed, test harness, migration tools (#219) | L | `/chore` | 5 | Unchanged |
| 7 | Backups, restore drill, copying content between environments (#220) | M | `/chore` | 5 | Unchanged |
| 8 | Posts (#221) | L | `/deliver` | 6, 7 | Posts served from EmDash |
| 9 | Pages, menus and site chrome (#222) | L | `/deliver` | 8 | Pages served from EmDash |
| 10 | Project stories (#223) | L | `/deliver` | 8 | Projects served from EmDash |
| 11 | Career, reading paths, Now, assessment; remove file content (#224) | M | `/deliver` | 9, 10 | No file-based content left |
| 12 | Test suite consolidation and gate re-measure (#225) | M | `/chore` | 11 | Unchanged |
| 13 | Documentation, skills and issues (#226) | M | `/chore` | 11 | Unchanged |

Slice 2 can run alongside slice 1. Slice 3 waits until slice 4's preview works on `dcc-web`
(decision 13). Slices 9 and 10 can run in either order. Parts of 12
and 13 happen inside each content slice, which deletes what it replaces; the last two slices
finish the job and re-measure.

### Slice 0: spike

A throwaway branch that is never merged, deployed to a scratch Worker with scratch D1, R2 and KV
resources that are deleted afterwards. It never touches `dcc-web`. Creating the scratch resources
needs Don's go-ahead. It answers these questions, and the findings are added to this page:

| # | Question | Pass |
|---|---|---|
| 1 | Do `@astrojs/cloudflare` and the current EmDash release (1.7.0 on 2026-12-01) build and deploy with this site's Astro version, with the existing pages still prerendered? | Site builds; existing pages unchanged |
| 2 | How well does `emdash/client` convert the two hardest posts (the one with ten captioned code fences, and the Wayfinder post)? | A written list of what needs hand repair, short enough to do by hand for 5 posts |
| 3 | Does a server-rendered post meet the budget, cache warm and cold? What is the CPU time on Workers Free for an uncached page and for an admin save? | LCP at most 2.5 s, JS at most 10 KB, total at most 150 KB. Both under 10 ms of CPU means the site stays on Free; otherwise Workers Paid before slice 5 (decision 6) |
| 4 | Do public pages keep the hash-based CSP with no `'unsafe-inline'` while the admin works under its own policy? | Both true, with no CSP violations in the browser |
| 5 | Does `wrangler preview` work with every binding (two D1, R2, KV, `ai`, `send_email`, vars), with `workers_dev: false`, from Workers Builds, for a branch name containing a slash? | A preview URL in the pull-request comment; contact form and questions panel work on it |
| 6 | Do EmDash's built-in blocks (a code block with a file name, a table, an image with a caption, an inline HTML block) render on a public page with no CSP violation, pass the accessibility checks, and read well in both themes with site CSS alone? The built-in table writes `style` attributes, its scroll area has no `tabindex`, and the code block has fixed dark colours. | Yes for each block, or a named list of the blocks that need a site renderer (decision 15) |
| 7 | Can a page live at a nested address such as `/privacy/tempo/`? | Yes, or a routing workaround that keeps the URL |
| 8 | Can Playwright run against a local D1 seeded from a file, in one server? | Seed and start in well under the current fixture build time |
| 9 | Can an SVG diagram that carries its own fonts be uploaded and placed in a body as an image, and can the file run no script when it is opened directly? EmDash leaves SVG uploads off by default. | Yes to both, or the six diagrams are exported to PNG once |
| 10 | With EmDash's Access mode: does an Access application on `/_emdash/*` protect the admin on a zone hostname while public pages and media stay open? Does "Previews only" Access put whole previews behind sign-in, let Don into the preview admin, and let the CI crawl through with a service token? | Yes to each, with the bypass rules and the service-token policy written down |
| 11 | Do image transforms give the widths and formats the budget was tuned for, and a 1200 px sharing image? | Yes, within the free transform allowance |
| 12 | Can `/api/questions` read a post's text from the site itself (a server route) in place of the built JSON file? | Yes, with the caller still unable to supply text |
| 13 | Are public pages still served from the edge cache when an Access application covers `/_emdash/*`? Cloudflare says the Cache API is not available to a Worker fronted by Access. | Cache hits on public pages with the Access application in place |
| 14 | With `preview_urls: true`, is anything but a preview reachable on `workers.dev`, such as a production version with production bindings? | No |
| 15 | Does importing a site package reset the target's content model as well as its content? | A written answer, used by `pnpm content:pull` and the model-change routine |
| 16 | A database filled from a site package has no user accounts. Who becomes Admin on it? | Only a person the Access policy admits |

If questions 3 or 4 fail, the plan stops for a new decision. Option (b) of decision 2 stays
possible for the failing templates, but EmDash does not support static output and does not
document a build that reads a remote database, so the site would own that path alone. If
question 10 or 13 fails, decision 7 is asked again: the choices left are passkeys on production
and a custom preview domain. If question 5 fails, slices 2 and 3 wait and the CMS slices use the existing
two-Worker shape (EmDash documents that shape as well). If question 6 fails for a block, that one
block gets a site renderer in the slice that first needs it, and every other block stays
built-in.

### Slice 0 results (spike run 2026-12-01)

The spike ran on a throwaway branch and a scratch Worker (`dcc-web-spike`, with its own two D1
databases, R2 bucket, KV namespace, hostname `spike.doncoleman.ca` and a private scratch
repository). It never touched `dcc-web` or `dcc-web-preview`. Everything scratch was deleted
afterwards (see "Clean-up" below).

**What was tested.** EmDash 1.6.0 with `@emdash-cms/cloudflare` 1.6.0, `@astrojs/cloudflare`
14.4.9, Astro 7.4.12, Wrangler 4.169.1 and React 19.3.1, on Workers Free. EmDash 1.7.0 and adapter
14.4.10 were published the same day and pnpm's one-day release-age rule held them back, so the
slice that installs EmDash re-runs the checks marked "re-test" on the release current at the time.

| # | Result | Answer |
|---|---|---|
| 1 | **Pass, with a workaround** | The site builds and deploys with the adapter and EmDash, and 28 of 29 existing pages come out identical apart from two extra style hashes in the CSP (the Wayfinder page also loads its assessment script through a new shared chunk). Neither prerender environment works as shipped: in `workerd` the build fails on the site's own render-time code (the Sätteri processor and the `node:fs` readers), and in `node` EmDash's middleware imports `cloudflare:workers`. A 12-line Vite plugin that swaps that import for a stub during prerendering makes `node` work. Every slice needs it while file content remains (4 to 10). |
| 2 | **Pass** | `markdownToPortableText` keeps headings, nested lists, bold, inline code, links, quotations, code blocks and images in all four real posts. The repairs are mechanical and can be scripted: split the code info string into language and file name (10 blocks), remove each `<Figure>` wrapper and move its caption to the image (5 figures), upload and relink 5 images, and replace the Wayfinder's six component lines by hand. |
| 3 | **Pass on budget; over the Free-plan line** | A server-rendered post meets the budget: LCP 0.6 s cached and 0.9 s uncached, no JavaScript, 54 KB (110 KB with a body image once question 11's setting is in). On Workers Free, an uncached post used 17 to 34 ms of CPU on first hits and 6 to 8 ms warm; an admin save 37 to 56 ms and 46 to 47 D1 queries; a publish 45 ms and 51 queries. Free allows 10 ms and 50 queries a request. Nothing was cut off, but save and publish sit on the query limit. By the rule set before the spike that means Workers Paid; Don chose to stay on Free (decision 6, below). |
| 4 | **Pass** | Prerendered pages keep the CSP `<meta>` with hashes; server-rendered pages carry the same policy as a response header; neither has `'unsafe-inline'`. The admin sends its own header (`'unsafe-inline'` for scripts and styles, `frame-ancestors 'none'`, `no-store`) on `/_emdash/*` only, and works under it: the one report is a blocked `eval` probe. |
| 5 | **Pass, except the pull-request comment** | `wrangler preview` works with the adapter and every binding (two D1, R2, KV, `ai`, `images`, `send_email`, vars) once the `SESSION` namespace has an id under `previews`, and `wrangler deploy` accepts the `previews` block. A branch with a slash becomes a dash in the address (`spike/emdash-214` gives `spike-emdash-214-<worker>…`). The contact form and questions panel work on a preview. From Workers Builds, a push to `spike/builds-test` built the preview `spike-builds-test` with the `previews` bindings and the base-config secrets, under a check run named `Workers Builds: <worker>`, and a push to `main` deployed production. **No comment was posted on the pull request** in three builds; the preview address is behind the check run's Details link only. The CI crawl works the address out from the branch name, so it does not need the comment. A newly connected Worker showed no "Set up Worker Previews" banner; `dcc-web` is an existing connection, so it will. |
| 6 | **Code and image pass; table needs a site renderer; isolated HTML fails** | With about 40 lines of site CSS and no markup of the site's own, the code block (with file name), captioned image, table and inline HTML block read well in both themes and pass axe at 390 and 1280 px. One CSP violation remains: the table writes `style="min-width: …"`, which the policy blocks, so by decision 15's exception **the table gets a site renderer** (`<PortableText>` accepts one through `components`). The image block's blur placeholder is also an inline style; `imagePlaceholders: false` removes it. The *isolated* HTML block does not work under the CSP (its frame inherits the policy) and is not used. The inline HTML block strips `style`, scripts and `<details>`. |
| 7 | **Pass** | An entry's slug cannot hold a slash. A page keeps its whole address in a unique `path` field and a catch-all server route looks it up, so `/privacy/tempo/` resolves. A server route cannot rewrite to the prerendered 404 page; it returns a bare 404 response and the site's 404 page is served. |
| 8 | **Pass** | A fresh local D1 is seeded on the production build in about 4 s: start `astro preview` on empty state and post the first setup step with content on. Today's fixture build takes 12 s. One server. The `emdash seed` command writes SQLite files only, and seed images given as local files do not load under the Cloudflare runtime, so fixture images are uploaded through the API or referenced by URL. |
| 9 | **Pass, with a condition** | The media library refuses SVG. An image field that lists `image/svg+xml` in `allowedMimeTypes` accepts it, and from the library it can be placed in a body (checked in the editor by Don). A stored SVG is served as a download with a sandbox policy, so opened directly it runs no script; as an `<img>` it draws with its fonts. The content model needs one SVG-enabled image field for diagrams. |
| 10 | **Pass** | On the zone hostname an Access application on `/_emdash` plus a Bypass application on `/_emdash/api/media/file` leaves pages, media, `/_image` and `/api/*` open and sends everything else under `/_emdash/` to sign-in. "Previews only" Access on the Worker puts whole previews behind sign-in, lets Don into the preview admin, and admits a service token (`CF-Access-Client-Id` and `CF-Access-Client-Secret`) for the crawl. Production and previews have different audience tags, held as `CF_ACCESS_AUDIENCE` in each. |
| 11 | **Pass, with a required setting** | Out of the box every body image is the full-size original (one post weighed 1,144 KB): EmDash only asks for resized media when the media address is authorised at build time. With `image.remotePatterns` for the media route on each served host (or `EMDASH_SITE_URL` in the build environment) it emits WebP at 640 to 1920 px, and a 1200 × 630 JPEG sharing image works (80 KB). `sizes` is derived from the image's own width, not the column, so slice 8 sets display widths. About seven transforms an image, far inside the free 5,000. |
| 12 | **Pass** | The handler is unchanged. The Worker entry gives it an `ASSETS` stand-in that falls back to an in-Worker call to a server route built from the slug, so the caller supplies only a slug and a hash. A real generation ran from an EmDash post and ignored text sent by the caller; drafts and unknown slugs answer 404. |
| 13 | **Pass** | With the Access application covering only `/_emdash`, public pages on the zone hostname are served from Workers Cache (a hit does not run the Worker), a saved draft leaves the live page alone and a publish purges it at once. Worker Previews are not cached at all, even with the cache enabled for them. |
| 14 | **Fail** | With `workers_dev: false` the Worker's main `workers.dev` address is off, but with `preview_urls: true` every production *version* has its own address (`<8 hex>-<worker>.<subdomain>.workers.dev`), runs with the production bindings and secrets (a production version answered with production's settings), and stays reachable after newer deploys, an older build's sign-in rules included. "Previews only" Access covers these addresses. Without Access they are public. |
| 15 | **Answered** | Importing a site package replaces the target's model with the package's: it removes the seeded scaffold and writes the package's collections and fields, and a field that existed only on the target is gone. It refuses (`TRANSFER_TARGET_NOT_EMPTY`) a target that holds entries or a model changed by hand after setup, and a refused import leaves a write block until it is abandoned. Drafts, revisions and media files travel; users do not. |
| 16 | **Pass** | With no users, the first person who signs in through Access becomes Admin; Don did, and is the only user. The service token alone got 401 from every admin route. It could, however, finish the setup step and choose sample content, because EmDash does not authenticate setup, and on 1.6.0 the account step still answered with passkey options in Access mode (the 1.7.0 source refuses it: re-test). |

**What the results change in the plan**

- **Decision 6: Don stays on Workers Free and accepts the risk (2026-12-01).** By the rule set
  before the spike the measurements call for Workers Paid: saves and publishes use four to five
  times the CPU figure and sit on the 50-query limit. Cloudflare refused none of them in testing.
  The risk accepted is that it starts to, most likely on an entry with more fields than the test
  post, and that a save or publish then fails outright. Slice 5 re-measures on the EmDash release
  current at the time, and the fallback is Workers Paid (USD 5 a month). The size of the Worker is
  not a factor: 12.6 MB against a 64 MiB limit on both plans (20 MB with all 38 admin languages;
  `admin: { locales: ["en"] }` trims it).
- **Slice 2 cannot ship as written (question 14).** Turning `preview_urls` on publishes every
  production version of `dcc-web` on `workers.dev`, outside the zone's API rate-limit rule (#89),
  until Access covers previews, which the plan placed in slice 5. **Don's decision (2026-12-01):
  slice 2 turns on "Previews only" Access for `dcc-web` together with `preview_urls`, and the
  service token for the CI crawl moves from slice 5 into slice 2.** Previews stop being public
  from slice 2.
- **Slice 4** sets `prerenderEnvironment: "node"`. Its findings are under "What slice 4 found". Its
  header middleware is written for the header contract; slice 5 has to check that it overrides what
  EmDash sets on server-rendered responses (`X-Frame-Options: SAMEORIGIN`, a shorter
  `Permissions-Policy`, and a public `Server-Timing` header with query counts).
- **Slice 5** sets `imagePlaceholders: false`, `admin: { locales: ["en"] }`, `mcp: false`, the
  image patterns from question 11, one SVG-enabled image field, and a `path` field on pages. It
  adds the two Access applications on the production hostname; the Worker's "Previews only"
  Access and the service token exist since slice 2, and the preview audience tag goes into the
  Preview base config. Setup is completed on production and on the preview database the same
  day, since anyone Access admits can finish it.
- **Slice 6** seeds through the setup call, not `emdash seed`, and keeps fixture content out of
  `seed/seed.json`: the seed is built into the production bundle.
- **Slice 7**: `pnpm content:pull` has to empty the preview database first (a package only goes
  into an empty site), and a pull resets the model as well as the content, so a model change
  under test is re-applied afterwards. Emptying a database means dropping EmDash's 75 tables in
  foreign-key order, or deleting and recreating the database.
- **Slices 8 to 10**: the table block is drawn by a site renderer; the isolated HTML block is not
  offered; route rules name each public route (the EmDash docs warn that a rule on a root
  catch-all also matches `/_emdash/`; not tried); body images get display widths.
- **Previews are never edge-cached**, so a preview shows uncached timings. The budget is judged on
  production.
- **A half-finished passkey setup locks a database**: it leaves an admin row with no credential and
  setup then refuses to continue. This only matters outside Access mode.

**Not tested**

- EmDash 1.7.0 and adapter 14.4.10 (held back by the release-age rule).
- The budget with Access on previews: a preview cannot be measured as a visitor would see it.
- The purge rate limit, restoring a revision, and changing media (the roadmap's notes on these
  come from the docs).
- Signed preview links for drafts, scheduling, menus and taxonomies.

**Clean-up.** Done on 2026-12-01. Deleted: the Worker `dcc-web-spike` with its previews, build
connection, secrets and the hostname `spike.doncoleman.ca`; the D1 databases
`dcc-web-spike-content` and `dcc-web-spike-questions`; the R2 bucket `dcc-web-spike-media`; the
KV namespace `dcc-web-spike-session`; the Access applications, policies and service token made
for the spike; and the private repository `drcdev/dcc-web-spike`. Checked from outside
afterwards: the account lists only the `dcc-web` and `dcc-web-preview` databases, no buckets and
no namespaces, the scratch hostname no longer resolves, and no scratch address runs the Worker.
The Access pieces were removed by Don in the dashboard and could not be checked from outside. Two
things remain on the account by design: R2 is enabled (slice 5 needs it) and the Zero Trust team
exists (slice 2 needs it). The spike's code is on a local, unpushed branch (`spike/emdash-214`)
until slice 4 has taken what it needs from it.

### Slice 1: constitution 5.0.0

Made with the `speckit-constitution` skill, in its own pull request, before any slice that would
break the current text. "Constitution amendment" below lists the clauses. `CLAUDE.md` gets a
one-line pointer update. No code changes.

**Done 2026-12-01.** The amendment follows the table, and adds three things the table did not
name. Principle V is retitled "Cached by Default", and Principle VI "Content in the CMS, Code in
Git". A "Transition to the CMS" section keeps the file and prerender rules in force for whatever
a slice has not yet moved, and is removed when slice 11 lands. Principle VIII lets the Worker
move to Workers Paid with no further amendment if Cloudflare refuses a save or publish.

### Slice 2: Worker Previews on `dcc-web`. **Done 2026-12-01**

Issue #82 was rewritten on 2026-12-01 and is this slice's issue.

- Update Wrangler to the current release.
- `wrangler.jsonc`: set `preview_urls: true`; add a `previews` block with the preview vars
  (`ALLOW_TURNSTILE_TESTING`, `SITE_ENVIRONMENT`), `ai`, `send_email`, and `DB` pointed at the
  existing `dcc-web-preview` database.
- `scripts/deploy/preview.ts`: apply migrations to the preview database, then run
  `wrangler preview --name <alias>`. Workers Builds on `dcc-web` gets this as its non-production
  command; builds on `dcc-web-preview` are switched off but the Worker is kept. Switching an
  existing Workers Builds connection to Worker Previews cannot be reversed.
- `src/lib/site-origin.ts`, `scripts/site-check/preview.ts` and `setup/config.json`: new preview
  address, new check-run name (`Workers Builds: dcc-web`), new alias length.
- Don sets the preview Turnstile secret with `wrangler preview base-config secret put`.
- **Access for previews, moved here from slice 5 after the spike (question 14).** With
  `preview_urls: true`, every production version of `dcc-web` gets its own `workers.dev` address
  that runs with production's bindings and secrets. So in the same change Don turns on Access for
  the Worker with the scope "Previews only" (Worker > Access tab), which covers previews and
  version addresses alike, with a policy that admits him and a Service Auth policy for one
  service token. The token's two values become GitHub secrets, and `scripts/site-check/preview.ts`
  sends them as `CF-Access-Client-Id` and `CF-Access-Client-Secret`. Previews stop being public.
  Access goes on before the deploy that turns `preview_urls` on.
- Workers Builds posts no comment on the pull request (spike question 5); the preview address
  is worked out from the branch name, as today, and a slash in a branch name becomes a dash.
- Setup check items 6, 9, 14, 15 and 16, their sections in `docs/setup.md`, the
  `setup-walkthrough` skill, and the tests that pin the two-Worker shape (`config-files`,
  `site-origin`, `deploy-preview`, `site-check/preview`, the setup-check tests, and the Worker
  `environments` test).
- Clean-up: rely on the 100-preview eviction. A clean-up job on pull-request close would need a
  Cloudflare token in GitHub, which the repository deliberately does not hold. The Workers Builds
  docs describe no automatic deletion when a branch is deleted.
- `docs/setup.md` "API rate-limiting rule": reword the note that production's preview URLs are
  off. With Access on previews from this slice, preview and version addresses on `workers.dev`
  answer only to Don and the service token, so the zone rule still covers every public address.

**Done when** a pull request's preview is served from `dcc-web`, the CI crawl passes against it
with the service token, an anonymous request to a preview and to a production version address is
sent to sign-in, a preview contact submission arrives marked as preview, and production is
untouched.

### Slice 3: retire `dcc-web-preview`

After ten merged pull requests or two weeks on the new previews, whichever is later, and not
before slice 4's preview works on `dcc-web` with the adapter (decision 13). Don deletes
the Worker in the dashboard; the pull request removes `env.preview`, `previewWorkerName` and the
last tests and docs that name it. The `dcc-web-preview` D1 database stays (D1 has no rename).
Closes #216.

### Slice 4: server foundation. **Built 2026-12-02**; the preview check is recorded in the pull request

Adds the adapter with no CMS, so adapter problems are found apart from CMS problems.

- `@astrojs/cloudflare`, `output: "server"`, and `prerender = true` on every existing route.
- One Worker entry: the adapter's, with `/api/contact` and `/api/questions` passed to the
  existing handlers. The handler code and its Worker tests stay as they are (241 tests in 16 files at slice 4).
- `wrangler.jsonc` follows the adapter (entry point, assets, `SESSION` KV in production and under
  `previews`); the generated e2e config follows.
- The header contract in `public/_headers` is applied to server-rendered responses by middleware
  as well, with a test that both paths send the same headers.

**Done when** the visual baselines, the budget and the API tests pass unchanged, and a preview
works.

**What slice 4 found**

- **Adapter and settings.** `@astrojs/cloudflare` 14.4.9 (14.4.10 was inside pnpm's one-day
  release-age window at install). `output: "server"`, `prerenderEnvironment: "node"`,
  `remoteBindings: false`, `session: false` and `imageService: "compile"`. Without EmDash the
  `cloudflare:workers` stub was not needed; slice 5 still needs it.
- **No `SESSION` namespace and no `IMAGES` binding.** `session: false` means no KV namespace was
  created and `wrangler preview` has no namespace id to need. Slice 5 creates the session
  namespaces when EmDash needs sessions and adds them to `previews`. `imageService` is
  `"compile"`, not `{ build: "compile", runtime: "cloudflare-binding" }`; the first slice whose
  server-rendered page serves an image (slice 8) must revisit it and add the `IMAGES` binding.
- **The Worker still runs only for `/api/*`.** The `assets` block is kept (`directory`
  `./dist/client`, `not_found_handling: "404-page"`, `run_worker_first: ["/api/*"]`). With
  `404-page`, a request that matches no asset never reaches the Worker, so no real route reaches
  Astro's renderer or the middleware yet. The first server-rendered page has to be listed in
  `run_worker_first`, or `not_found_handling` has to be dropped and Astro serve the 404 page.
- **Server-rendered pages cannot import the file-content render path.** An on-demand route that
  reaches the Sätteri Markdown processor (through `getPostSummaries`, for example) fails to
  bundle ("Rolldown failed to resolve @bruits/satteri-wasm32-wasi"). This constrains slices 8 to 10;
  three throwaway build-test routes needed `export const prerender = true`.
- **Wrangler commands read different configs.** `deploy`, `dev`, `preview` and `versions` read the
  generated `dist/server/wrangler.json`; `d1 migrations` and `wrangler types` read
  `wrangler.jsonc`. `wrangler deploy --env` is ignored after an adapter build, because the
  environment is fixed at build time. The two deploy scripts work unchanged.
- **Worker entry and tests.** `src/worker.ts` is built by `createWorkerEntry`
  (`src/lib/worker-entry.ts`) on the adapter's `handle()`. The Worker tests run the API router
  directly through the Vitest pool's `main: "./src/index.ts"`.
- **Header contract.** `src/lib/header-contract.ts` parses `public/_headers`; `src/middleware.ts`
  applies it to server-rendered responses and skips prerendered ones. A fixture-only page and
  `tests/e2e/header-contract.spec.ts` prove a static and a server-rendered page end up equal.
- **Test tooling.** The unit runner filters the adapter's Vite plugins out of `vitest.config.ts`
  (Node cannot load the workerd builds of Sätteri and Shiki), and `indexing.test.ts` builds inside
  the repository. The e2e Worker config is made from `dist/server/wrangler.json` into
  `dist/server/wrangler.e2e.json`, and the E2E server needs `pnpm run build` first.
- **`astro preview` does not compress.** Under the adapter it sends every response without
  `Content-Encoding`, so the fixture site's budget pages measured about 345 KB instead of about
  77 KB. The fixture site is now served by `wrangler dev` on its build's generated config, like the
  E2E server. A later slice that measures server-rendered pages uses Wrangler too.
- **Output.** 29 HTML pages, identical to before apart from one duplicated
  `https://challenges.cloudflare.com` token dropped from the contact page's CSP meta tag, plus a
  new `.assetsignore`.
- **Not yet proven when this was written:** the branch preview on `dcc-web` and the production
  deploy after the merge. Slice 3 still waits for both.

### Slice 5: EmDash installed

- Packages: `emdash`, `@emdash-cms/cloudflare`, `@astrojs/react`, `react`, `react-dom`.
- Resources, created by Don through the setup walkthrough: D1 `dcc-web-content` and its preview
  twin, R2 `dcc-web-media` and its preview twin, KV session namespaces, the
  `EMDASH_ENCRYPTION_KEY` secret and `EMDASH_SITE_URL`. The site stays on Workers Free (decision
  6, settled after the spike); this slice re-measures a save and a publish on the EmDash release
  it installs, and Workers Paid is the fallback if either is refused.
- `src/live.config.ts`, the Worker entry re-export, and the admin sign-in from decision 7:
  EmDash's Access mode, and an Access application on production `/_emdash` with a second, Bypass
  application on `/_emdash/api/media/file`. "Previews only" Access and the service token exist
  since slice 2. Production and previews have different audience tags: each is stored as
  `CF_ACCESS_AUDIENCE`, as a Worker secret and in the Preview base config.
- **The full content model, designed in this slice's plan** and committed as `seed/seed.json`
  (model only) with `docs/content-model.md`. It has to exist before the first production
  request, because the seed applies only to an empty database.
- Off: comments, co-editing, sandboxed plugins, and the MCP endpoint, which is on by default in
  EmDash, so the config sets `mcp: false`. The EmDash cron is
  added only if scheduled publishing is wanted; the setup check that reports any cron as a
  problem changes with it.
- Don completes first-time setup on production straight after the deploy. The preview database
  is set up the same day so no empty preview is ever public. In Access mode the first person
  through becomes Admin, so the Access policy admits only Don before either database is opened.
- New setup-check items for the content database, bucket, namespace, secret and admin sign-in.
  The privacy policy gains a line only if anything about visitors changes (nothing should).

**Done when** Don can sign in at `/_emdash/admin` on production, no public route reads from the
content database, and the budget and CSP tests still pass.

**Where it stands (2026-12-02).** Built and deployed (pull requests #233 and #234). Don made
the Access applications and the Cloudflare resources, set up the admin on the preview and on
production, and is the one Admin on each. The setup check reports all six new items complete.
The two databases were set up before the move to Categories and Tags, so Don changes their
taxonomies by hand (see `specs/053-emdash-install/quickstart.md`). He did this on production
and on the shared preview database on 2026-12-03: each lists only Categories and Tags, on posts
and projects, and a saved project shows both. Nothing is open for slice 5.

**Results (2026-12-02, EmDash 1.7.0, Workers Free).**

- **Save and publish on production.** Measured with `wrangler tail` while Don created, saved and
  published one test post. Every request finished with outcome `ok`; none was refused.

  | Request | CPU time | Wall time |
  |---|---|---|
  | Create the post | 53 ms | 1,603 ms |
  | Save | 49 ms | 1,891 ms |
  | Publish | 41 ms | 2,055 ms |
  | Heaviest reads (the manifest; the post after publish) | 40 ms | 961 ms; 581 ms |
  | The other 18 reads | 2 to 30 ms | 97 to 1,156 ms |

  The writes are four to five times the 10 ms CPU figure for Workers Free, as the spike found,
  and Cloudflare did not refuse them. Decision 6 stands: the site stays on Workers Free, and
  Workers Paid ($5 a month) is the fallback if a save or publish is ever refused.
- **Database use.** Don read 115,000 rows read and 6,000 rows written on `dcc-web-content` from
  the D1 metrics page after the measurement. The window may include first-time setup, which
  builds every table and applies the model, so these are an upper bound for one save and one
  publish. The number of queries for each request was not recorded: this EmDash release no
  longer sends `Server-Timing` on production.
- **Re-tests on the preview (FR-026).** Don reports each gave the expected result: the account
  step offered no passkey sign-up, a content request made with only the service token was
  refused, and a second setup call made with only the service token answered that setup was
  already done.
- **Public pages on production.** Don reports the home page, a post, the contact form and the
  questions panel work as before.

**Barriers met (FR-033).**

- **The admin could not load on production after the first deploy.** It stayed on "Loading
  EmDash...". The production build runs a step that previews and tests do not: it removes every
  file under `_astro/` that no built file names, so a draft's pictures are never served. Only
  the server code names the admin's entry scripts and stylesheets, so the step removed them.
  Pull request #234 keeps scripts and stylesheets that the server code names, and a build test
  now checks a production build. A later slice that renders a public page on request and uses
  an imported picture will meet the same step for pictures.
- **The first requests to an empty database were slow.** The first few requests to the media
  address on production took 6 to 12 seconds, and one timed out at 25 seconds. Later requests
  took about 0.13 seconds. The cause was not confirmed; EmDash preparing the empty database on
  first use is the likely one.
- **EmDash made two taxonomies of its own.** Every database gets Categories and Tags from
  EmDash, beside the model's Topics and Themes. Don chose to use the built-in two and drop the
  custom two (see `docs/content-model.md`).
- **EmDash writes the signed-in address to the Worker log.** Each admin request logs the
  identity Access passed on, which includes Don's email address. It is his own account's log
  and holds no visitor data.
- **The admin shows Categories and Tags only on a saved entry.** A new, unsaved post or project
  has no taxonomy panel. It appears in the editor's side panel after the first save.
- **A refused field does not say what its rule is.** A project's problem line must be one
  sentence of at most 140 characters with closing punctuation. When it is not, the admin says
  only "Problem does not match the required format". Slice 10 looks for a way to show the
  writer the rule.

### Slice 6: fixture seed, test harness and migration tools

- `seed/fixtures.json`: the fixture posts, projects, pages, career steps, reading paths and Now
  entry that today live as files under `tests/fixtures/`, loaded into a local D1 for Playwright.
- The fixture build is the one seeded Playwright server. The seed is bundled into it
  as `.emdash/seed.json` and a Playwright setup project applies it through the setup call. It first
  ran beside a second, real-content server on the original port; slice 11 retired that server and the
  fixture build took the original port, 4321 (Don's decision of 2026-12-03).
- `scripts/migrate-content/`: one-off scripts that read the current files, convert bodies with
  `emdash/client`, upload and relink images, and write drafts. They can be re-run safely (matched
  by slug) and are deleted in slice 12.
- CI checks the committed seed in the `static` job through a unit test that calls `validateSeed`
  (`tests/unit/content-model/fixture-seed.test.ts`), not through a separate `emdash seed --validate`
  step. The command only calls the same function.
- A fixture-only page, `/built-in-blocks/`, draws one of each built-in block with EmDash's
  renderers, and the table through the site's `BlockTable` renderer.

**Done when** the Playwright projects pass against the seeded server, and the migration scripts
have run twice against a local EmDash with the second run creating nothing.

**What slice 6 found**

- **Seed.** `seed/fixtures.json` is a whole seed (the model plus the fixture content), so
  `validateSeed` checks it whole and the builder copies it as is. It holds 17 posts (13 generated,
  three fixture posts and `built-in-blocks`), 5 projects, 2 pages, 3 career steps, 2 reading paths
  and 1 Now entry, with category and tag terms. Relations are written as `$ref:<collection>:<slug>`,
  with the referenced entries first. There is no `$media` entry: its file form does not load under
  workerd and its URL form refuses loopback addresses. The images are 22 PNGs under
  `tests/fixtures/seed/media/`, which the fixture site serves at `/fixture-media/...`.
  `node scripts/migrate-content/fixture-seed.ts` wrote the seed once. It was not part of the gate, and
  no test pinned the seed to the fixture files, because each content slice deletes the files it
  replaces, so the seed was edited by hand from then on and never regenerated byte-identically. Slice 8
  deleted the generator; the seed is maintained by hand (`docs/testing.md`, "Changing the seed"). A test
  holds everything except the content and the terms equal to `seed/seed.json`.
- **Server.** The fixture root's `wrangler.jsonc` declares `CONTENT_DB`, `MEDIA` and `nodejs_compat`
  (the plan had not expected the flag). The setup project finishes in two calls in about 1 s on a
  server that is ready in about 15 s. A second setup call answers 409, and the project accepts that
  only when `/built-in-blocks/` answers 200. The fixture build takes 9 to 11 s at 2.5 to 3.3 GB peak.
- **Built-in blocks.** `/built-in-blocks/` exists only in the fixture build. EmDash's code block,
  captioned image and the table through `BlockTable` are clean under the Content Security Policy and
  write no `style` attribute. One page-local rule sets `--emdash-caption-color`, because EmDash's
  `#666` gave 2.97:1 against the dark theme. Slice 8 must carry that value into the real block CSS.
  The visual project grows from 66 to 70 subjects per platform, its `open()` helper freezes the
  footer year only when the page has a footer, and `tsconfig.json` excludes `tests/fixtures/server`.
- **Migration CLI.** `node scripts/migrate-content/cli.ts [--collection <name>]... [--content-root
  <dir>] [--dry-run] [--dev-bypass] [--help]` reads `EMDASH_URL`, `EMDASH_TOKEN` and the optional
  `EMDASH_HEADERS`. `--dev-bypass` works only against a loopback address. It writes drafts only and
  skips any slug that exists. The writer's client interface has no publish, update, schedule or
  delete call. Don runs it against production in slices 8 to 11, and no agent holds a token
  (decision 14).
- **Local dry run (2026-12-03, `astro dev`, empty local database).** 29 drafts: posts 5, projects 6,
  pages 8, career steps 7, reading paths 2 and Now 1. 24 uploads made 22 media items (the library
  reused 2 by content hash), and 17 terms were created. A second run created nothing. The report
  lists what needs hand repair, by kind: dropped components (8 in posts, 9 in pages), inline HTML
  (11 and 3), menu fields (7 in pages, slice 9), a project's `visuals` as `story-visuals` lines
  (6, slice 10), draft and `visible` flags written as drafts, and one code caption. The `writing`
  and `projects` landing files are skipped (menus, slice 9). SVGs are reported and not uploaded.
- **Two writer defects, fixed.** `createTerm` answers `{ term }` where the client's type says a bare
  term, so a new term had no slug and was rejected. A picture in the second body field replaced the
  whole field with an image object, which the server refused.
- **Left as is.** A new category label is title-cased from its slug, so `agentic-ai` becomes
  "Agentic Ai". Don can correct it in the admin.
- **Not from this slice.** The prerender log lines "R2 binding MEDIA not found" and "EmDash
  middleware error" are in `main`'s CI log too.

### Slice 7: backups and copying content

Before any real content depends on the database.

- A written restore procedure and one real restore drill: D1 Time Travel, an offsite SQL dump
  (EmDash documents a four-file export because of its full-text tables), and a copy of the media
  bucket. EmDash's own daily JSON backup cannot be restored, so it is not used.
- `pnpm content:pull`: copy production content to local development and to the preview database
  (decision 9), using EmDash's site package export and import. Don runs it when he chooses, never
  on a schedule, because a refresh wipes whatever is being tested on the previews. It needs an
  Admin-role token on Don's machine. The package carries production drafts and revisions but no
  user accounts.
- `docs/operations.md` holds all of it, plus the EmDash upgrade routine and how to change the
  content model on production and keep the committed baseline in step.

Done: see `docs/operations.md`. The real restore drill passed on 2026-12-04 (dump restored into a
scratch database, Time Travel proved on it, media copied through the backup bucket and compared
object by object); the page holds the record and what it found.

### Slices 8 to 11: move content

Every content slice follows the same order, so production never shows a gap:

1. Write the tests against the fixture seed (Principle I).
2. Build the templates' new data path (EmDash query, route cache, purge on publish).
3. Run the migration script against the shared preview database first and then against production.
   Entries arrive as drafts. Don checks each on the branch preview, makes the hand repairs and
   publishes them in the preview admin, so the preview crawl that gates the merge finds every
   linked post and `verify` can pass. He then checks each on production and publishes there.
   Nothing public changes yet, because no template reads them.
4. Merge the switch-over pull request. The templates now read EmDash.
5. In the same pull request, delete that collection's files, validators, fixtures, tests and
   author docs.
6. Compare every address in the last static sitemap, and every line of `public/_redirects`,
   against the new site. Every old URL must answer as before.

Edits to a collection are frozen between steps 3 and 4.

Step 5 puts the file deletion in the same pull request as step 4, so the pull request that deletes a
collection's files cannot be the source of step 3's migration. The migration reads the files as they
stand on `main` in git (`git archive` of a named commit into a temporary folder, passed to the CLI as
its content root), and the freeze keeps `main`'s files unchanged until step 6 passes. After the
merge `main` no longer holds them, and a re-run must name a commit that does: the merge's first parent
is the last one. Slice 8's script, `scripts/operations/migrate-posts.sh`, does this.

A slice that changes the content model applies the change to the shared preview database first,
where it shows on every open preview. Don applies it, by hand or by running the slice's script,
because no agent holds a token (decision 14).

**Slice 8, posts.** Body conversion and hand repair; images to the media library with stored
dimensions; code blocks, tables and captioned images as EmDash's built-in blocks, with a caption
that names a file stored as the code block's file name; site CSS for those blocks in both
themes; topics as terms in EmDash's Categories (decision 12), with post pages reading categories
only; listing, series, topic and paginated pages; related posts; reading time computed from
Portable Text; RSS as a server route; drafts and signed preview links; the questions panel
reading its source from a server route (the cache key changes once, so every question set
regenerates once within the usage bucket).

Decision 15 shapes the rest of this slice. The Wayfinder post becomes plain prose, with its five
Practical Application paragraphs written into it. The self-assessment moves to its own page, a
code route whose address is chosen in this slice's spec, and the post links to it. Its
definition stays a file until slice 11. The sample post is retired. `CodeBlock`, `ScrollTable`,
`PostImage`, `Figure`, the Shiki plugin and theme, `PracticalApplication` and the title-card
link to the assessment are deleted, and syntax highlighting, the copy button and heading ids go
with them.

**Slice 9, pages, menus and site chrome.** It ran after slice 10, by Don's choice on 2026-12-05
(slice 10's status says why). Page entries with a template choice (default, home,
About, contact); the home intro as fields; About's body as two fields, one each side of the
career timeline, with its three Recognition entries as ordinary images and text; Work with me
rewritten without `Lead` and `CallToAction` (decision 15); header
and footer menus as EmDash menus, replacing
the `nav` fields and the two landing files; `visible` and `draft` collapse into EmDash's draft
and published states; the nested privacy page; the sitemap and `robots.txt` as the site's own on-request routes, which replace
EmDash's (the sitemap address changes to `/sitemap.xml`); old-site redirects moved from `public/_redirects` to
Astro's `redirects` config so they stay reviewed code; the 404 page; site-wide `noindex` on
previews decided at request time from `SITE_ENVIRONMENT`, not at build.

**Slice 10, project stories.** A story is a short form and one body (decision 15). The form
holds the title, the problem line, the description, status, themes (terms in EmDash's Tags, which
project pages read; they ignore categories), the date, the list picture, the sharing picture,
the demo, stand-in and source links, the invitation sentence, and `replacedBy` as a relation.
The body is ordinary rich text. The four parts are plain headings.
The Options comparison is a built-in table, with each answer as a word and the chosen option in
bold. Pictures and diagrams are built-in images with captions, and the six diagrams are uploaded
to the media library. The problem line keeps its rule (one sentence, 140 characters, closing
punctuation), and the admin's refusal does not explain it, so the slice looks for a way to show
the rule beside the field. A reusable section in EmDash's library holds the four headings and an
empty comparison table, so a new story starts from the usual shape. The template still draws
the header, the links, the invitation and the story navigation.

That removes `validateProjectStory`, `checkOptions`, the `project-parts` Markdown plugin,
`ProjectPart`, `PartPicture`, `OptionsTable`, the `visuals` setting, `pnpm run fonts:diagrams`
and the diagram size-cap tests. Nothing checks a story's shape any more, and the picture beside
each part and the ticked comparison table are lost.

**Slice 11, the rest.** Career steps, reading paths (relations to posts and projects) and the
Now entry move. Now is a collection with one entry; nothing enforces the count, so its template
must cope with none or several. The assessment definition becomes a data module. Then the content
files and their collection configuration, the MDX, Markdown and sitemap packages, the
image-folder check, draft asset pruning, the file-based fixture builder used by the `build`
Vitest project and the content test helper are removed. The fixture build that serves the seeded
Playwright server stays, and it moves to port 4321 (slice 11).

### Slice 8 status

**Merged and live (2026-12-05, PR #241, merge `5f75589c`).** Posts are served from
EmDash on request and cached at the edge; the post files, their schema and validators, the Shiki
colours and the post body components are deleted; the self-assessment has its own page. Don ran the
migration against the preview and production, repaired and published the four posts, and approved.
The address comparison after the deploy passed (below). Open: the picture resizing in #244, the
constitution wording in #243, and the `interactive` address rule on the two live content databases,
which waits for slice 9.

**What slice 8 found**

- **Home and About are drawn on request.** The two pages list posts (Recent writing, Start here, the
  career timeline), so they moved from prerendered to on-demand routes while their own text stays in
  files until slice 9. The production build's chunks for both reach no `node:fs` and no Sätteri import
  (`tests/build/on-demand-routes.test.ts`). The build's prune step removed the pictures those pages
  draw, so it now keeps by name the pictures the on-demand page files name and those in `src/assets`.
  This is the R10 proof (spec FR-030a): it passed with no fallback.
- **The assessment has its own page.** The Wayfinder self-assessment moved out of the post to
  `/interactive/wayfinder/`, a prerendered page. The post links to it once. A result link made
  before the move opens the post at the top and shows no result.
- **One more child sitemap.** The sitemap index names the built pages' sitemap, as before, and one more
  child sitemap, drawn on request, that lists the home page, About, every listing, series and topic page
  with its page numbers, and every published post. Drafts are never listed. Slice 9 moves the sitemap
  to EmDash.
- **Request count.** With the edge cache on, every request to the Worker counts toward Workers Free's
  100,000 a day, static files included (Cloudflare's Workers Cache overview). A page view is about 5 to
  9 requests, so roughly 11,000 views a day fit. The money cost stays USD 0; Workers Paid is the
  fallback if Cloudflare refuses requests. Don notes the daily count after the first week.
- **What was lost, by decision 15.** Syntax highlighting, the code block's copy button and heading
  anchors. None of the four posts links to a heading.
- **Tests.** Every post test moved to the seeded server (4322), whose seed holds 21 posts. The 4321
  server holds no post in its local database, the seeded server has no `/api/*` and refuses resized
  image addresses (localhost is not an allowed image host), and Astro reuses
  `node_modules/.astro/data-store.json` unless `content.config.ts` itself changes (`docs/testing.md`).
- **Address comparison.** Passed after the deploy on 2026-12-05: all 54 addresses in the reference set
  (29 answering 200, 24 forwarding with a 301, and the retired sample post's 404) answer as they did
  before the switch, so the edit freeze on posts ended that day. Also seen with public requests: the
  feed lists 4 posts, the writing sitemap 14 addresses, a second request to a post is a cache hit, and
  reading times are 2, 9, 10 and 15 minutes against 2, 9, 11 and 15 before.
- **Body pictures and the sharing image are not resized (#244).** Found on production after the
  deploy. The migration wrote body pictures into the posts without their width and height, and
  EmDash's image block resizes only when it knows both, so three posts send 0.6 to 1.1 MB of
  full-size body pictures. The sharing image asks the image service for `jpg`, which it does not
  recognise (`jpeg` works), so it gets the 2.2 MB original back. The lead picture and the cards are
  resized correctly. No local test can see a resized picture, and the one preview check that would
  have caught this was not walked. Slices 9 to 11 must not migrate pictures until the migration tool
  records their width and height.
- **The preview crawl needs the posts published on the preview.** The crawl gates the merge and
  follows the links from the project stories and the assessment page to the posts, and the shared
  preview database holds no published post until Don publishes them there. The content-slice order
  therefore needs "publish on the shared preview database" before `verify` can pass, and the posts
  stay published there because every later pull request's preview reads that database. Slices 9 to 11
  (pages, projects, the rest) will meet the same thing for any page the crawl reaches.

### Slice 12 status

**Built, not yet merged** (issue #225). The migration scripts and the content absence guards are deleted, the CI
gate has three tiers, the `sections` and `e2e` Playwright projects are one, the `build` Vitest project is one file
with one production build, every visual baseline is regenerated on both platforms, and `docs/testing.md` is
rewritten around the layer table, the placement rule and one measurement. Nothing a visitor sees changes.

**What slice 12 built**

- **Deleted.** `scripts/migrate-content/`, the four round scripts and their shared helper, the page and project
  model steps, and their unit tests and fixtures. The four absence guards (`file-content-removed`,
  `file-based-pages-removed`, `file-based-projects-removed`, `no-post-files`) and the dead rows of
  `fixture-site-content.test.ts` went with them. The one guard that still held something live, that
  `package.json` names no MDX, Sätteri or sitemap package, moved into `astro-config.test.ts`.
- **Three CI tiers.** Skip-safe, docs and full. The content-only tier, its `test:build:content` script and its
  test are gone, and a path under the old `src/content/` folder runs the full gate.
- **The gate's build moved.** `pnpm run build` now runs in the `build-tests` job, off the `e2e` job's path.
- **One Playwright project for browser specs.** `sections` folded into `e2e`, which takes every spec the `a11y`,
  `budget` and `visual` projects do not match. The project count is five. `playwright test --list` reports 2028
  tests before and after (e2e 319 and sections 763 became e2e 1082).
- **One production build.** The `build` project holds `tests/build/production-build.test.ts` and runs one Astro
  build, where it ran five. The source-only checks it held moved to the unit project.
- **Baselines.** All 82 shots were regenerated on both platforms, 164 images. Before the refresh, both
  update runs passed against the old images with none rewritten, so nothing had drifted past the compare threshold.
  The refresh changed 12 macOS and 10 Linux images, all within the threshold (the footer, the project rows and, on
  macOS, the retired story header); the other shots came out byte-identical.
- **Docs.** `docs/testing.md` lost the contract-row mapping, the build budget and the dated gate-time history, and
  points to nothing under `specs/`.

**What slice 12 found**

- **The `build` project stays, thinned.** The plan said "no `build` Vitest project", on the ground that its builds
  proved file rules were wired into the loader. By slice 12 that was no longer what the three remaining files held.
  They hold checks that only a real `astro build` shows: the Worker chunks each route reaches, the classification of
  injected routes, the production-only absence of fixture routes, `_redirects`, `_headers`, the generated
  `wrangler.json`, the `_astro` name check added in slice 11 and the font files. Deleting them would have weakened
  real checks, so Don chose on 2026-12-07 to keep the project, cut to one file and one build. The constitution's
  test-placement rule already names build tests, so nothing needed amending.
- **`addresses.ts` stays.** `src/lib/content/addresses.ts` is cut to its two href helpers, `postHref` and
  `projectHref`, which the Worker-drawn pages and the feed use. Its path helpers and `src/lib/content/errors.ts`
  were used only by the migration CLI and are deleted.
- **A preview build's "it builds" has a new home.** The build test no longer makes a preview-mode build. The
  Workers Builds preview build of every pull request does, and the preview crawl in the `e2e` job waits for it and
  fails if it failed.

**Follow-ups.** If the CI figure is not shorter than 7:59, shard the `e2e` job with Playwright's `--shard`, as its own
chore. Slice 13 retires the `/content` skill and its mentions in `.claude/skills/_shared/`, writes the writing
guide and rewrites `docs/operations.md`. The first full-tier push to `main` after the merge is the confirming CI
figure; it is Don's to read, and a docs follow-up records it if it differs from the pull request's.

**Measured gate time.** Before is the base commit `4736f3b0`, taken on 2026-12-07; the method is in
`docs/testing.md`, "Measured gate time".

| Gate | Before | After |
|---|---|---|
| Local `pnpm run verify` | 303.22 s | 268.44 s |
| Local `pnpm run test` | 93.07 s | 70.18 s |
| CI `verify`, full tier | 7:59 (run 47988143044); median of three pushes 10:06 | 7:46 (run 48000197387, pull request #253: 7:56 less the 0:10 preview crawl) |

### Slice 11 status

**Built, not yet merged.** The last content files are gone: the career steps, the reading paths and the Now
entry are EmDash entries drawn on request and cached at the edge, the self-assessment definition is a data
module in code (`src/data/assessments/wayfinder.ts`), and no content is read from a file. The content files,
their collection configuration, the file-based readers and validators, the file fixtures and the old fixture
builder are deleted, and so are the MDX, Markdown and sitemap packages. The test server on 4322 is retired:
the one seeded server is on 4321. The constitution is amended to 5.0.1 (the Transition section and the wording
about content in files are removed; the amendment was made with the `speckit-constitution` skill), which
closes #243.

**What slice 11 found**

- **Query counts.** Measured on the seeded server under `wrangler dev` with `EMDASH_QUERY_LOG=1`, one uncached
  request with no cookies each: the home page makes 15 queries (the limit set for it) and About makes 12, far
  inside Workers Free's 50.
- **The Now line is drawn from two fields.** The open-to sentence is the first field, a space, a link to
  `/contact/` and a full stop. The file version differed from this in its full stop and apostrophe; Don accepted
  the difference.
- **The production build differs from the preview build.** A build in production mode is now tested (it must
  build, and every file under `dist/client/_astro/` must be named by a client file or server code and the
  other way round), because a production-only step once deleted the admin's files.
- **Icons are inlined components.** The six icons are Astro components that draw the same markup the old build
  gave, with a test that holds each to the captured text.
- **The CI content-only tier is empty.** No path is content-only; a path under the old content folder runs the
  full gate. The tier's name stays in the workflow and the changed-paths script.

**Follow-ups.** The `/content` skill has nothing left to edit and points to where work goes; slice 13 retires
it. **Address comparison.** Passed on 2026-12-08, after the deploy of merge `f14cf5c7` (pull request #251): all 46
reference addresses on the public site answer as before the switch. The freeze on career steps, reading paths
and Now ended with it.

### Slice 10 status

**Merged and live (2026-12-06, PR #247, merge `88a90477`).** Project stories, the Projects page and the
project part of the sitemap are drawn on request from EmDash entries and cached at the edge, and the
project files, their schema and validators, the story components, the project fixtures, `docs/projects.md`
and `pnpm run fonts:diagrams` are deleted. Don ran the migration against the preview and production,
published the six stories on both, and approved. The address comparison after the deploy passed (below).
Open: the six diagrams, which Don left out of both rounds and can add in the admin without a pull
request. His cache check on production after the merge passed on 2026-12-06 (recorded as a comment on
PR #247).

**What slice 10 found**

- **It ran ahead of slice 9, on purpose.** Don chose the order so that project pages are already drawn on
  request when slice 9 moves the menus, and no temporary menu copy or constitution exception is needed.
  Until slice 9, the project pages read the menus, the page shell and the sitemap index from files, the
  same way the home and About pages do since slice 8. Nothing in this slice depends on slice 9.
- **Query counts.** Measured on the seeded server under `wrangler dev` with `EMDASH_QUERY_LOG=1`, one
  uncached request with no cookies each: the Projects page makes 2 queries and a story page makes 5, both
  inside the target of 10 and far inside Workers Free's 50. Each page makes one list read, or one entry
  read with its replacement, so the count does not grow with the number of projects.
- **The bundled renderer needs `fs`.** EmDash's own rich-text renderer is bundled with postcss (through its
  HTML sanitizer), and the bundler turns postcss's `require("fs")` into an import of `fs`. Post pages have
  run that code on the Worker since slice 8, and `nodejs_compat` provides `fs`. The Worker bundle check in
  `tests/build/on-demand-routes.test.ts` now pins the allowance narrowly: one `fs` import, from the
  renderer's own file, marked as the bundler's `require` rewrite. The Projects page must reach no `fs` and
  no Sätteri module, and a story page only that one. Any other `fs` import, or the same one from another
  file, still fails the check.
- **A field update erases a rule unless it is sent back.** EmDash's field API replaces a field's stored
  rule with nothing when the update does not carry it. Changing the problem line's label alone would have
  dropped the 140-character limit and the one-sentence pattern without an error. Don's model step reads
  the field, sends the label with the stored rule unchanged, reads it again, and stops unless the rule is
  exactly as before (`scripts/operations/project-model.ts`). The label is the only way the rule shows
  beside the field, because EmDash has no help text for a content field.
- **The model change is applied by script, not by the seed.** The seed only applies to a fresh database,
  so the new label and the `project-story` section reach the two live databases through the model step in
  each round, while `seed/seed.json` and `seed/fixtures.json` carry them for new databases and the
  fixture server.
- **Tests moved to the seeded server.** Project behaviour is tested on port 4322, whose seed
  holds 7 projects (6 published and a draft). The file-based project specs, fixtures and build tests are
  deleted. The visual baselines for `story-template`, `retired-story-header` and `project-row` are the
  ones this slice moves; no other baseline changes.
- **What was lost, by decision 15.** Nothing checks a story's shape (four parts in order, one comparison
  table, one chosen option), the picture beside each part, the tick marks, "Chosen" label and caption of
  the comparison table, and the diagram size cap with its font script. A new diagram carries its own fonts
  or is a PNG. `docs/operations.md` carries the writing conventions over as conventions, not checks.
- **Files slice 9 is likely to conflict on.** `wrangler.jsonc` (`run_worker_first`), `src/config/cache.ts`
  (`CACHE_ROUTES`), the sitemap block of `astro.config.mjs`, `src/pages/sitemap-writing.xml.ts`,
  `seed/fixtures.json`, `seed/seed.json`, `docs/content-model.md`, `docs/testing.md`,
  `tests/helpers/content.ts`, `scripts/build-fixture-site.ts` and `scripts/ci/changed-paths.ts`. The
  merge rule, from the plan: this slice lands first and slice 9 rebases on it. The two lists in
  `wrangler.jsonc` and `cache.ts` are append-only, so keep both sides. In the two seed files keep both
  sides' entries. For the sitemap, whichever lands second re-applies the other's addresses.
- **Address comparison.** Passed after the deploy on 2026-12-06: all 55 addresses in the reference set
  (30 answering 200, the six stories and the Projects page among them, 24 forwarding with a 301, and the
  retired sample post's 404) answer as they did before the switch, so the edit freeze on projects ended
  that day. Also seen with public requests: a second request to the Projects page and to a story is a
  cache hit, the writing sitemap lists the seven project addresses and the static sitemap lists none,
  each story has its four headings, one comparison table and one photo served as a resized WebP, and
  Tempo's retired note links to Cadence.
- **The preview crawl passes with no project published.** Slice 8's crawl failed until its posts were
  published on the shared preview database, because other pages linked to them. Here the first crawl
  passed (21 pages, 23 links) with no project published: the Projects page showed its empty state and
  nothing linked to a missing story, so the crawl had not visited one. It was run again after Don
  published the six on the preview and then covered them (27 pages, 36 links). A green crawl does not
  show that new content was visited; compare the page count.
- **The stories went live without their diagrams.** Don published the six stories on the preview and on
  production without uploading the diagrams. No test needs them, so nothing was red, and the preview
  check that an SVG is served unchanged and draws with its text is not recorded as walked. Slices 11 to 13
  should not assume a diagram is live until one is placed and seen.
- **What is still Don's.** Uploading and placing the six diagrams on production. The cache check after the
  merge (a scratch draft project through its signed preview link, a publish that shows on the story, the
  Projects page, a neighbour, the home page and the sitemap within a minute, and unpublishing it) passed
  on 2026-12-06 and is recorded as a comment on PR #247.

### Slice 9 status

**Merged and live (2026-12-06, PR #249, merge `cd074371`).** Every page is an EmDash entry with a template
(default, home, About or contact), drawn on request by one catch-all route and cached at the edge under the
`pages` tag and both menu tags. The header and footer are EmDash menus: saving a menu clears its tag
(`emdash:menu:<name>`), so a change shows within about a minute, and in six minutes at worst. `visible` and
`draft` became EmDash's draft and published states, a page's address is its `path`, and a draft opens through the
admin's signed preview link. The site serves its own `/sitemap.xml` and `robots.txt` on request; the three old
sitemap addresses forward to `/sitemap.xml` with a 301. The old-site redirects moved from `public/_redirects`
into `src/config/redirects.ts`, and the 404 and assessment pages are drawn on request. `not_found_handling` is
gone from `wrangler.jsonc`, so the Worker answers every address that has no static file. `noindex` on previews is
decided per request from `SITE_ENVIRONMENT`. The page files, the two landing files, their schemas and validators,
the page body components, `docs/pages.md` and `public/_redirects` are deleted. The tests moved to the seeded server.

Don ran backup A and both rounds of `scripts/operations/migrate-pages.sh` (8 drafts, 5 pictures and 8 menu items on
each site, no error, from `main` at `868b941a`), published the seven pages on the preview and on production (Work
with me stays a draft), ran backup B, walked the three preview checks (the contact form, the admin's preview button
for a draft page, a menu change) and approved. The address comparison after the deploy passed (below).

Open: Don's Search Console step (submit `/sitemap.xml` once); the live check of a page change and a menu change on
production; and the preview check on the answer in the redirect finding below.

**What slice 9 found**

- **A prerendered page cannot read menus from the database.** The 404 and assessment pages still drew the old
  file-based menus at build time, so they had to move on request before the seeded server could even start. Without
  that, a prerendered `/404` made Astro throw "unable to find a component instance for route /404", and every readiness
  poll got a 500. Any later page that wants EmDash data must be on request too.
- **The readiness poll is `/writing/`.** `/` is a not-found on the 4321 server (it holds no page) and on 4322 until the
  seed is applied, so Playwright polls `/writing/` on both.
- **The production prune step would have deleted the fonts.** The build removes files nothing names. With no
  prerendered page, only the server code names the font faces, so the step deleted them and production would have
  shown every page without its font. It now keeps scripts, stylesheets and font files the server code names.
- **A splat redirect was broken.** Astro drops a rest parameter's trailing slash, and the adapter wrote a broken splat
  line into `dist/client/_redirects`, so the two paged topic sources (`/writing/topics/drift/` and
  `/writing/topics/convergence/` with a page number) are small on-request routes instead of config entries. Every
  other old-site redirect is in `src/config/redirects.ts`, and a test holds it to a copy of the old file's lines.
- **Routes became reachable when the Worker began answering every address.** EmDash, the adapter and Astro inject
  routes outside `/_emdash/` (for example the OAuth discovery documents and the server-island route). While
  `not_found_handling` caught unmatched paths, such a route that no spec made public answered the static 404. `src/config/injected-routes.ts` now
  classifies each as served or not-found, a build test fails on an unclassified one, and the header middleware
  answers the not-found ones with the site's own page. EmDash has no setting that leaves out the OAuth discovery
  routes when `mcp` is off; asking upstream is a follow-up.
- **The page catch-all also matches addresses under `/_emdash/`.** An address there that no EmDash route serves (such
  as `/_emdash/api/mcp`, which `mcp: false` leaves out) used to get the static 404; now it resolves to `/[...slug]`, and
  EmDash's sign-in check, which goes by the address, answered it 401 before the page could. The header middleware now
  answers any address under `/_emdash/` that resolved to the catch-all with the site's not-found page, before EmDash
  runs, and every route EmDash serves there is untouched (research R6).
- **The seeded server has the real contact API (Don's decision, 2026-12-06).** It is built with production's Worker
  entry, a local `send_email` binding and Cloudflare's Turnstile test secret, so the contact form's submit rows
  reach the real API. The questions API has no database or `ai` binding there, so the panel tests stub it. The
  fixture build went from 6 s to 7 s on warm caches, and start-up to ready stayed at 2 s.
- **Query counts.** Measured on the seeded server under `wrangler dev` with `EMDASH_QUERY_LOG=1`, one uncached
  request with no cookies each: the privacy page 10, home 12, About 11, not-found 9, sitemap 4. The limit is 15
  (Workers Free allows 50). The not-found render is no higher than a default page, and it reads only the menus
  and the page list. An address the `path` rule could never hold gets the
  not-found page without a database read.
- **The menu purge is by tag.** A page's menu items resolve to `/pages/<slug>`, which the site maps to the page's
  `path`. Saving a menu clears `emdash:menu:<name>`, and every page carries both menu tags, so one save reaches
  every cached page.
- **The sitemap is the site's own.** One `urlset` of addresses, with the `pages`, `posts` and `projects` tags and the
  5-minute lifetime, so a publish clears what it lists. A page at a reserved address or at an old redirect source is
  left out because the code route or redirect wins.
- **The admin's "View published" link points at `/pages/<slug>`, which answers 404.** Checked in the installed
  `@emdash-cms/admin` 1.7.0: its `contentUrl()` builds `/<collection>/<slug>` for a collection with no URL pattern, and
  `pages` has none (a pattern cannot hold a nested address). The catch-all answers `/pages/<slug>` with the shared
  not-found page without a page query, because `pages` is a reserved first segment. The site's pages answer at their
  `path`. The link is EmDash's; a friendlier answer is a follow-up (plan.md lists it). Draft preview links are at
  `/pages/<id>/` and work, because the site draws them.
- **The migration report counts six things, table rows included.** Paragraphs, headings, list items, links,
  pictures and table rows (a table's header row counts, its `| --- |` line does not). A table that lost or gained a
  row between the file and the entry is a `count-mismatch` error unless an accepted change explains it. The
  Technology page's table is the one the counts were added for.
- **Open preview check (finding M10): a redirect may carry no `X-Robots-Tag` on a preview host.** The Worker answers first only for `/api/*`, `/_emdash/*` and `/_image`, so the asset layer answers a redirect source from
  `dist/client/_redirects` before the Worker runs, so the middleware's header does not reach it, and nothing read here
  shows whether `public/_headers`' preview rule is attached to such a response. The risk is small (a 301 with no body
  behind Access). Don can check with `curl -sI` on a redirect source on a preview host and look for `x-robots-tag`. If
  it is missing, the fix is a Worker-first rule for the redirect sources, in a later change.
- **Tests.** Every page test runs on the seeded 4322 server; the 4321 server holds no page. The header-contract spec
  now compares a static file the asset layer answers on 4321 (`public/og-default.png`) with the probe page on 4322.
  The `sections-*` baselines were deleted with the page they showed. The visual comparison on the finished branch
  matched 69 shots and moved 14, in four groups, none a regression: the home shot's introduction card and the phone
  career-timeline shot used to show the real home and About page files, which the fixture site copied, and now show
  seeded fixture text; the contact-form shot shows the contact template's own privacy sentence and a two-paragraph
  note; the built-in-blocks shot is now a seeded page inside the default page template, not a bare probe page. Those
  14 were regenerated on both platforms. The header, open menu, not-found, assessment and every post and project
  shot stayed byte-identical. The visual project now shoots no real page text at all.
- **What was lost, by decision 15.** The page body components (`SideImage`, `Lead`, `CallToAction`, `WideImage`,
  `FullImage`), the picture beside each of About's Recognition entries (they are now a picture followed by text, and
  lose their small size and place), the rule that the home page's introduction is all or nothing, the check that a
  page's pictures carry alt text, and the position and link-text clash checks of the menus. Work with me was rewritten
  without `Lead` and `CallToAction`. `docs/content-model.md` "Lost rules" says who covers each.
- **Address comparison.** Passed after the deploy on 2026-12-06: all 55 addresses in the reference set (30
  answering 200, 24 forwarding with a 301 to the same target, and the retired sample post's 404) answer as they did
  before the switch, with the one accepted difference, the sitemap's move. The page and menu edit freeze ended that
  day. Also seen with public requests: `/sitemap.xml` lists 27 addresses, the three old sitemap addresses each
  forward to it with a 301 and `robots.txt` names it; the header shows Home, Writing, Projects, About and Contact
  and the footer Privacy policy, Terms of use and Technology, from the EmDash menus; `/work-with-me/` answers 404;
  a second request to a page is a cache hit; the OAuth discovery address and `/pages/about/` answer the not-found
  page; and the privacy policy and terms of use still publish the contact address as a `mailto:` link. The CI crawl
  of the preview before the merge listed all seven page addresses among the pages it visited.

### Slice 12: test suite consolidation

See "Test simplification" and "Slice 12 status". Finishes the deletions, simplifies the CI tiers, regenerates the
visual baselines on both platforms once, re-measures the gate and rewrites `docs/testing.md`.

### Slice 13: documentation, skills and issues

See "Documentation overhaul". Also retires the `/content` skill, updates the other pipeline
skills and `CLAUDE.md`, decides on a draft-only agent token, which is a Contributor's (decisions 4
and 14), closes #122 (publishing
Work with me becomes a click) and re-scopes the open content issues (#160, #161, #164, #168,
#170, #171, #178, #189) so they are specified against the CMS.

## Functionality that may be lost

"After" is what the plan as recommended would leave. "Mitigation" is what the plan does about it;
"accepted" means nothing.

### Guarantees about content

| # | Today | After | Mitigation |
|---|---|---|---|
| 1 | Invalid content fails the build with a message naming the file. About 30 rules: strict schemas, real dates, topic typos, duplicate addresses, missing images, no level-1 heading, alt text on every image, and more. | A bad edit is caught only if a field rule catches it on save. EmDash fields support required, length, pattern, range, unique and fixed options. Everything else can reach the live page. | Field rules for what they cover. Templates render defensively (skip a missing reference, never error). The rest is accepted. |
| 2 | Cross-entry rules: a reading path cannot name a missing post, a career step cannot link a draft, a retired project's replacement must exist, menu positions cannot clash, at most four paths, exactly one Now entry. | Not enforced. Relations stop a link to a missing entry in the editor, but not a link to a draft. | Templates drop what they cannot resolve. Accepted otherwise. |
| 3 | A page address cannot collide with a code route (`prerenderConflictBehavior: "error"` and a file-system check). | A page slug could shadow or be shadowed by a route. | Reserved slugs as a field pattern. |
| 4 | Project stories are checked for shape: four parts in order, one Options table, exactly one chosen option, yes, partly or no in every cell. | Not checked. A story is one body, so the parts, their order, the table and the chosen option are habits and not rules. | A reusable section gives a new story the four headings and an empty table. Accepted otherwise (decision 15). |
| 5 | Wayfinder: the post's From and To lines and Practical Application paragraphs must equal the assessment data, and anchors must match headings. | Not checked. The paragraphs are written twice, once in the post and once in the assessment data, and the anchors are gone. | A unit test on the data module for what stays in code. The post text is accepted as unchecked. |
| 6 | Unused images, stray image folders and draft-only assets are detected or pruned at build. | Unused media stays in the bucket until removed by hand. | Accepted. |

### Review, history and recovery

| # | Today | After | Mitigation |
|---|---|---|---|
| 7 | Every content change is a pull request that Don approves, with a branch preview of exactly what will ship. | A change is live when Don presses Publish. No pull request, no CI run. | Decision 4: only Don publishes; signed preview links show a draft on the real site first. |
| 8 | Git history, blame and diff for every sentence; `git revert` undoes a change. | EmDash revisions per entry. One open bug (emdash#4028): saving a draft of a published entry puts its SEO fields and taxonomy terms live at once, and revisions do not record them. | Backups (slice 7). Accepted otherwise (decision 5). |
| 9 | One commit can change a template and the content that needs it, and one revert restores both. | Code and content change separately. Restoring the database to a point in time rewinds all content, not one entry. | Order of work in each slice (content first, code second). Accepted. |
| 10 | The content model is code, reviewed like code. | The model lives in each database and is changed by hand or by script per environment; environments can drift. | The committed seed and `schema.json` baseline, and a documented routine in `docs/operations.md`. Drift remains possible. |
| 11 | Content is in the repository, so an agent can read, search and edit it with no credentials, and Don can write offline. | Reading content needs the site and a token. No offline writing. | Decision 14, later. `pnpm content:pull` for local reading. |

### Writing features

| # | Today | After | Mitigation |
|---|---|---|---|
| 12 | Thirteen components can be placed anywhere in a body, with props and slots. | None can. Single-use widgets are fixed in their template, and everything else is standard prose or a built-in block. `SideImage`, `WideImage`, `FullImage`, `Lead`, `CallToAction` and `Figure` are dropped. | Decision 15. Custom functionality is revisited in a later update. |
| 13 | Inline HTML in prose (`<kbd>`, `<abbr>`, `<sub>`, `<mark>` and so on) and footnotes. Only the sample post uses them. | Not available in the editor. HTML blocks exist but strip `style` and scripts. | Accepted; the sample post is retired. |
| 14 | Code blocks are highlighted at build by Shiki with class-based colours, and take a `caption` and a copy button. | EmDash's built-in code block: one colour of text, a `language-*` class and a file name. No highlighting and no copy button. | A caption that names a file becomes the file name, which covers all ten captions in use. Accepted otherwise (decision 15). |
| 15 | Heading ids come from Astro's slugger; links to `#headings` and the Wayfinder anchors rely on them. | Built-in headings have no ids. A link to a heading opens the page at the top, and the assessment loses its jump links to the five shift headings. | Accepted (decision 15). No published content links to a heading today. |
| 16 | Project stories are written as plain Markdown. | They are written as rich text in one body, after a short form for the settings. | A change of habit, not a loss of output. |
| 17 | Diagrams with embedded Inter subsets are made by `pnpm run fonts:diagrams`, held to 16 KB by tests and reviewed in a pull request. | A diagram is an uploaded picture. No script, no size cap and no review. A new diagram has to carry its own fonts or be exported as an image. | Accepted (decision 15). The six existing files already carry their fonts. Spike question 9. |
| 18 | The contact page's note and privacy link are written in MDX with exact markup, placed outside the form because of how Turnstile handles focus. | The contact template owns that markup; the note becomes a text field. | Template code. |

### Serving, performance and security

| # | Today | After | Mitigation |
|---|---|---|---|
| 19 | No page view runs code or touches a database. Nothing to be down except the asset layer. | An uncached view runs the Worker and reads D1. A D1 or Worker fault can now take pages down. Each deploy starts with an empty cache unless `cross_version_cache` is set. | Edge caching with purge on publish. Spike question 3: a cached page does not run the Worker. |
| 20 | Published changes appear when the deploy finishes, deterministically. | A purge is rate limited (5 a minute, burst 25, on any plan), a limited purge fails silently and is not retried, and restoring a revision or changing media purges nothing. A page may stay stale until its cache lifetime ends. | A short cache lifetime with revalidation. |
| 21 | Every image is resized at build by sharp, at widths and qualities tuned to the budget, with dimensions known. Sharing images are generated at 1200 px. | Images are resized on request by Cloudflare Images. The free allowance is 5,000 unique transformations a month; past it, new transformations fail with an error and nothing is charged. | The site has few images; watch the allowance. Budget re-tuned in slice 8. |
| 22 | One strict CSP everywhere: hashes, no `'unsafe-inline'`. | The public pages keep it. The admin under `/_emdash/` runs with EmDash's own policy, which allows inline scripts and styles. | Scoped to the admin path and behind sign-in. Spike question 4. Needs constitution wording. |
| 23 | `public/_headers`, `public/_redirects` and the static 404 page are applied by the asset layer for free. | Server-rendered responses get none of them automatically. | Middleware for headers, Astro `redirects`, a server 404; each with a test. |
| 24 | No sign-in surface. The only server code is two small endpoints. | An admin UI and about 216 API routes on the production hostname, plus React in the build and a dependency that releases every one to two weeks. No security advisories published so far. | Decision 7. Dependabot scope widened to npm for these packages. |
| 25 | Whether a build is indexable, and whether drafts exist in it, is fixed at build time and cannot be wrong at run time. | Both are request-time decisions. | A test that preview responses are `noindex` and never serve unpublished entries to visitors. |
| 26 | Runs within Cloudflare's free plans. | Still Workers Free, but an admin save and a publish run at four to five times Free's CPU figure and at its limit of 50 D1 queries a request (spike question 3). Cloudflare may refuse one. Images does not charge past its free allowance. | Decision 6: the risk is accepted; Workers Paid (USD 5 a month) is the fallback. |
| 27 | The only stored data is a question cache. | The content database also stores Don's admin account, sessions and an activity record. No visitor data, provided comments and forms plugins stay off. | Stated in the constitution and checked in slice 5. |

### Previews, tests and workflow

| # | Today | After | Mitigation |
|---|---|---|---|
| 28 | A branch preview shows that branch's content, drafts included, exactly as it would ship. | A preview shows the branch's code against the shared preview copy of content, which may be stale. A model change under test shows on every open preview. Drafts are previewed on production by signed link. | `pnpm content:pull` to refresh. |
| 29 | Previews are fully separate from production (another Worker). | Previews are deployments of the production Worker in open beta. A fault in the feature, or a mistake in the `previews` block, is closer to production. | Slice 3 keeps the old Worker until the new path has soaked. Rollback below. |
| 30 | CI checks the real content on every change: accessibility of real pages, a link crawl of the preview, the budget on real templates. | CI sees fixture content only. Real content is checked by nobody unless we add a check. | Run the existing crawler against production on a schedule or by hand. Accessibility of real content is accepted as unchecked. |
| 31 | The `/content` skill and the content-only CI tier let an agent make a content change end to end. | Both retired. An agent drafts new entries through a token at most; it cannot edit a published entry. | Decisions 4 and 14. |
| 32 | A menu change moves the shell baselines, which forces a reviewed visual diff. | A menu change is an admin edit with no visual check. | Accepted. |
| 33 | Local development needs nothing but the repository. | It needs a local database with content, and EmDash reports slow reloads on Cloudflare in development (emdash#4038). | `pnpm content:pull` and the fixture seed. |
| 34 | Anyone with the link can open a branch preview. | Every preview page asks for Don's Access sign-in. The CI crawl uses a service token held as two GitHub secrets. | Decision 7. Accepted. |

### Body content after decision 15

| # | Today | After | Mitigation |
|---|---|---|---|
| 35 | Each part of a project story is its own section with a picture beside it. The comparison is drawn with a tick, a tilde or a cross beside each answer, a "Chosen" label and a caption, in a labelled region that scrolls by keyboard. | One column of prose. Pictures sit in the text where the writer puts them. The comparison is a plain table with each answer as a word and the chosen option in bold. | Accepted (decision 15). Site CSS styles the built-in table. |
| 36 | The self-assessment sits inside the Wayfinder post, with a link to it in the post's title card. A shared result link opens the post and shows the result. | The assessment is its own page and the post links to it in prose. A result link shared before the move opens the post and shows no result. | Accepted, unless slice 8's spec adds a small script on the post that forwards an old result link. New result links point at the new page. |
| 37 | A wide table in a post scrolls inside a labelled region that takes keyboard focus. Body images are served at widths tuned to the budget. | EmDash's table has its own scroll wrapper with no label and no `tabindex`, and EmDash's image block chooses its own widths. | Spike questions 6 and 11. A block that fails the accessibility gate gets a site renderer. |
| 38 | The markup of every block in a body is this site's code and changes only in a reviewed pull request. | The markup and default styles of code, tables and images come from EmDash and can change in a minor release. | The fixture seed holds one of each built-in block in use, so the visual, accessibility and CSP checks run on them at every upgrade. |

### What does not change

Every public URL, the RSS address, the contact form and its Worker code, the questions panel's
behaviour, the theme and the design of everything outside a body. The self-assessment keeps its
questions, its scoring and the format of its result link, and gains an address of its own. There
is no search, JSON-LD or view counter to lose.

### What is gained

Writing in an editor with drafts, revisions, scheduling and a live preview link; publishing in
seconds without a branch; an image library; built-in redirects when a slug changes; and, if
wanted later, full-text search and structured data. In the codebase: no content schemas,
validators or Markdown plugins, no body components and no renderers of the site's own, one test
server in place of two, and no second Worker.

## Test simplification

Figures are from a count of the suite on 2026-12-01. Lines are exact; the split between groups is
a first pass and mixed files are estimated.

| Group | Files | Lines | Plan |
|---|---|---|---|
| Content validation (schemas, file rules, real-file readers, author-doc guards) | 40 | 4,537 | Delete, slice by slice. A handful of product rules survive as field rules in the seed. |
| Fixture and guard machinery (`fixture-site.ts`, the fixture-site tests, `helpers/content.ts` and its test, the real-content guard, the content-tier guard, `config-mdx`) | about 11 | about 1,450 | Delete in slices 11 and 12. With no real content in the repository, the rule "tests never name real content" enforces itself. |
| Content-coupled (7 build tests, 10 Playwright specs that derive expectations from real files) | 17 | 5,188 | Rewrite against the fixture seed, with fixed expectations. Aim to cut the two largest specs (`blog.spec.ts`, `self-assessment.spec.ts`) while doing so. The assessment specs follow it to its own page in slice 8. |
| Body components, site renderers, project story parts and diagram fonts (decision 15) | 16 | 1,188 | Delete in slices 8 to 10. These files are counted inside the other groups, most of them under Rendering: the tests of `Lead`, `CallToAction`, `SideImage`, the image sections, `CodeBlock`, `ScrollTable`, `PostImage`, the Shiki classes, `ProjectPart`, `PartPicture`, `OptionsTable`, the parts plugin, `PracticalApplication` and the diagram fonts. |
| Two-Worker and preview shape (`config-files`, `site-origin`, deploy and setup-check tests) | about 12 | part of 10,267 | Rewrite in slices 2 and 3. |
| Rendering: component tests, pure logic, layout, theme, accessibility templates, visual | 128 | 14,632 | Keep, less the decision 15 files above. Fixture-site specs move to the seeded server. |
| Worker and API | 25 | 3,929 | Keep. One change: the questions source. |
| Setup check, CI and repository guards | about 60 | most of 10,267 | Keep; unrelated to content. |

What the gate looks like afterwards:

- **A thinner `build` Vitest project.** The first plan deleted it: its 20 real Astro builds and 12
  syncs existed to prove that file rules are wired into the loader. The behaviours it also covered
  (sitemap, feed, drafts per environment, indexing, question source) became integration tests
  against the running Worker. What was left by slice 12 shows only in the output of a real build (the
  Worker chunks each route reaches, injected routes, `_redirects`, `_headers`, the generated
  `wrangler.json`, the `_astro` files), so on 2026-12-07 Don kept the project as one file with one
  production build (see "Slice 12 status").
- **One Playwright server**, the fixture build on port 4321 seeded from `seed/fixtures.json`,
  replacing the real-content server (retired in slice 11, when the one server also took over the original port
  4321). This leaves one fixed port (4321) for sibling worktrees to collide on instead of two.
- **Three CI tiers, not four:** skip-safe, docs and full. The content-only tier has nothing left
  to classify. `changed-paths.ts` and its 545-line test shrink.
- **New, small:** the seed validates in CI; templates tolerate missing references; previews are
  `noindex` and hide unpublished entries; server responses carry the header contract.
- **Built-in blocks are tested as a reader sees them.** The fixture seed holds one of each
  built-in block the site uses (a code block with a file name, a table, a captioned image). The
  visual, accessibility and CSP checks run on that page, so an EmDash upgrade that changes the
  markup shows up in the gate. No component test replaces the ones decision 15 deletes.
- **Visual baselines:** all 164 (82 per platform) are regenerated once, in slice 12, after the site CSS for the
  built-in blocks has settled. Until then each content slice refreshes only the shots it moves.
- **`docs/testing.md`** loses the 200-line contract-row mapping, the build budget and the dated
  gate-time history, and keeps the layer table, the placement rule and one current measurement.

The target is a gate that is shorter than today's (CI 6:15, local 5:39), measured in slice 12.
No number is promised before the spike shows how long a seeded server takes to start.

## Documentation overhaul

| File | Lines | Plan |
|---|---|---|
| `docs/posts.md`, `docs/pages.md`, `docs/projects.md` | 724 | Replace with one `docs/writing.md`: how to write, preview and publish in the admin, what each field is for, which built-in blocks the site styles, images, code blocks, drafts, and the usual shape of a project story. Their guard tests go with them. |
| `docs/content-model.md` | new | Every collection and field, what the templates expect, and which rules are enforced on save. The reviewed description of a model that no longer lives in code. |
| `docs/operations.md` | new | Backups and restore, copying content between environments, changing the model on production, upgrading EmDash, what to check after a publish. |
| `docs/testing.md` | 631 | Rewrite, as above. |
| `docs/setup.md` | 785 | Rewrite the sections for the Worker, Workers Builds, preview no-index, analytics and contact bindings; add sections for the content database, media bucket, session store, encryption secret, admin sign-in and Access on previews. Stays one section per setup-check item. |
| `docs/design-source.md` | 123 | Light edit: the "Content structure" section. |
| `docs/design/*` | 457 plus 60 images | Closed design comparisons with old preview addresses. Proposal: delete. Don's call. |
| `docs/emdash-roadmap.md` | this page | Delete when slice 13 merges; its lasting content moves to `docs/operations.md` and `docs/content-model.md`. |
| `CLAUDE.md` | 81 | Remove the `/content` pipeline; describe the one-Worker preview; add where content lives and that agents do not publish. |
| `.claude/skills/content` | 124 | Retire in slice 13. Since slice 11 it has nothing left to edit and only points to where the work goes. |
| `.claude/skills/{deliver,tweak,squash,chore}` and `_shared/` | | Light edits: preview address, the triage lines that mention content schemas and `/content`, the verify tiers, the fixture-site wording in `visual-baselines.md`. |
| `.claude/skills/setup-walkthrough` | 201 | Rewrite the database and secret steps. |
| `specs/` and `.specify/chores/` | | History. Left as they are; `docs/testing.md` stops pointing into them. |
| `VOICE.md` | 186 | No change. It still governs prose, wherever it is typed. |

## Constitution amendment

A major version (4.0.0 to 5.0.0), because two principles are redefined. It is made with the
`speckit-constitution` skill and reviewed as its own pull request. The table says what each
change must achieve; the skill produces the wording.

| Clause | Why it cannot stand | What the new text needs to say |
|---|---|---|
| VI. Content as Files: "All public content lives in the Git repository as Markdown or MDX", "There is no CMS and no database for public content", "Invalid content fails the build" | The plan is the opposite of each sentence. | Retitle. Authored content lives in EmDash (D1 and R2). Code, configuration and the model's baseline live in Git. Only Don publishes. Field rules replace build failure, and templates must not fail on bad content. Backups are required. |
| V. Static by Default: "Every public page is prerendered at build time. There is no server-side rendering for public content", and the closed list of `/api/` endpoints | Pages are rendered on request; the admin and its API are new server code. | Public pages are server-rendered and served from the edge cache, with the same no-JavaScript and minimal-script rules. Name the admin under `/_emdash/` as permitted server code, limited to signed-in use. Keep the endpoint list and add to it. |
| VIII. "Only `/api/*` invokes Worker code; every other request is served as a static asset" | False after slice 8. | Say what runs Worker code and that static files are still served directly. |
| VIII. "Worker configuration, D1 migrations and Cron Triggers are committed and applied through CI, never by hand" | Content and model changes are made in an admin UI; EmDash applies its own migrations. | Scope the rule to code and infrastructure. Say how the model is changed and recorded. |
| VIII. "Usage stays within Cloudflare's free plan limits" and the product list | R2, KV, Images and Access are added. The site stays on Workers Free (decision 6), with admin saves at the edge of its limits. | Name the products and the plan; keep the indexed-query rule. |
| II. Automated Release Gate: "Nothing reaches production unless…" and "Every branch gets a preview deployment" | A publish reaches production with no CI run. | Scope the gate to code and configuration. Keep the preview rule, worded without naming a mechanism. |
| III. Human Review of Every Change | Content changes are no longer pull requests. | Add: content is reviewed by the act of publishing, which only Don does; agents create drafts. |
| I. Test-First: "content schemas" and the list of layers | The schema and build layers lose their subject. | Replace with the seeded integration layer; keep everything else. |
| IV. First-Party Before Custom | EmDash replaces a first-party Astro feature. | No change to the principle. The amendment records the reason: content collections cannot give an editor, drafts with preview, or publishing without a deploy. Decision 15 applies the same principle inside a body: EmDash's built-in blocks come before a custom block or a site renderer. |
| VII. Private Data | An admin account and sessions are stored. | Say that the only stored account is the site owner's and that no visitor data is added. |
| IX. Cost Ceiling | No new cost: the site stays on Workers Free (decision 6). | Probably no wording change; the amendment states the monthly cost (USD 0) and names Workers Paid (USD 5) as the fallback. |
| X. Accessible, Fast and Private | A new surface that is not a public page. | Say that the standards apply to public pages and that the admin is outside them. |
| Technology Constraints, Security Baseline, Development Workflow | They name static hosting, `public/_headers` and build tests. | Bring into line: adapter and EmDash in the stack, the header contract applied to both paths, admin sign-in as a control, the test placement wording. |

## Risks

| Risk | Likelihood | What it would cost | What the plan does |
|---|---|---|---|
| Server-rendered pages miss the performance budget or need `'unsafe-inline'` | Medium | The recommended rendering model | Spike questions 3 and 4; fallback to prerendering |
| Worker Previews breaks or changes while in beta | Medium | Blocked pull requests, since the preview crawl gates every merge | Soak before slice 3; rollback below; pin Wrangler and upgrade deliberately |
| `wrangler preview` still fails with the Astro adapter (workers-sdk#16775) when slice 4 starts | Medium | No preview for any pull request once the adapter is in | Slice 3 waits for slice 4, so `dcc-web-preview` is still there to fall back to |
| EmDash changes faster than the site can follow | Medium | Upgrade work every few weeks, or falling behind on fixes. Since decision 15 the public markup of code, tables and images is EmDash's, so a minor release can change how a page looks | Stable 1.x policy; an upgrade routine; no plugins at all; one of each built-in block in the fixture seed, under the visual, accessibility and CSP checks |
| A built-in block breaks the strict CSP or the accessibility gate | Medium: the table writes `style` attributes and its scroll area has no `tabindex` | A site renderer for that block, which decision 15 set out to avoid | Spike question 6; one renderer per failing block and nothing wider |
| Project stories drift from the four-part shape once nothing checks it | Medium over time | Stories that read unevenly | A reusable section as the starting point; the shape written down in `docs/writing.md`; Don reads every story before publishing |
| Model drift between production, preview and local databases | High over time | Pages that work on a preview and fail on production | Committed baseline and a written routine; previews seeded from production |
| A bad publish with no gate | Certain to happen eventually | A broken or wrong page, live | Defensive templates, revisions, preview links |
| Monthly cost exceeds USD 13 | Low | A constitution breach | The site stays on Free; the fallback, Workers Paid, is USD 5 |
| Cloudflare refuses an admin save or publish on Workers Free | Medium: both run at four to five times the CPU figure and at the 50-query limit | Don cannot save or publish until the plan changes | Accepted by Don (decision 6). Slice 5 re-measures; Workers Paid is one dashboard change |
| The migration loses or mangles content | Medium for 5 posts with rich bodies | Hand repair | Drafts first, Don reads every entry before publishing, the files are deleted in the switch's own pull request, and the migration reads them from `main` in git, so they stay available until the merge |
| The work stalls half way | Medium | Two content systems and two test fixtures at once, which is worse than either | Every slice leaves production working; slices 8 to 11 are planned as one run |

## Rollback

- **Slices 2 and 3.** Until slice 3, switch Workers Builds on `dcc-web-preview` back on and
  revert the slice 2 pull request. The switch of `dcc-web`'s own Workers Builds connection to
  Worker Previews cannot be reversed, which is one reason slice 3 waits for slice 4. After slice 3, the fallback is EmDash's documented
  named-environment shape, which means recreating a preview Worker.
- **Slices 4 to 7.** Revert the pull request. No public page depends on the database yet. The
  Cloudflare resources can stay or be deleted.
- **Slices 8 to 11.** Each can be reverted on its own until the next one merges, because the
  revert restores that collection's files along with its templates. Edits made in the CMS after
  the switch would need copying back by hand. After slice 11 removes the file content system,
  going back means a new migration in the other direction.

The point of no easy return is the merge of slice 8. The spike and slices 1 to 7 are the time to
change course.

## Sources and confidence

- **Repository facts** come from four read-only inventories of `main` 553cb617 (content model,
  tests, docs and skills, Worker and deploy). The constitution clauses quoted here were read
  directly. Test classification is a first pass by file header and imports.
- **EmDash facts** come from the docs source in the `emdash-cms/emdash` repository at commit
  `35d40a3` (the folder that builds docs.emdashcms.com), the npm registry, and GitHub issues.
  The preview-deployments, field-validation and schema-evolution pages were read directly for
  this plan. Version 1.6.0 and the open state of emdash#4218 were confirmed by direct query.
- **Worker Previews facts** come from the Cloudflare docs and the Wrangler changelog, read
  through a tool that summarises pages, so exact wording should be rechecked against
  <https://developers.cloudflare.com/workers/previews/> before it is relied on. The open-beta
  label was confirmed in the installed Wrangler's own help output, and the open state of
  workers-sdk#16775 by direct query.
- **Left to the spike, and now answered there** ("Slice 0 results"): performance and CPU cost of
  server rendering for this site; the size of the Worker bundle; whether the strict CSP survives;
  nested page addresses; seeding a local D1 for tests; whole-preview Access with a service token
  for the CI crawl; whether public pages still cache with Access in front of the admin;
  `send_email` under a `previews` block; how Workers Builds names a preview for a branch with a
  slash. Not tried: whether a mistake in the `previews` block can fail a production deploy (a
  correct block did not).
- **The spike (2026-12-01)** ran EmDash 1.6.0, `@astrojs/cloudflare` 14.4.9 and Wrangler 4.169.1
  on a scratch Worker on Workers Free, with scratch D1, R2 and KV resources, a scratch hostname
  and a private scratch repository connected to Workers Builds. CPU times are from
  `wrangler tail`, query counts from EmDash's `Server-Timing` header, the budget from the
  repository's own measurement pointed at the scratch Worker, and accessibility from axe with the
  suite's tags. Questions 15 and 16 were first read from the EmDash source and then run. Cloudflare
  limits (64 MiB Worker size, 10 ms CPU and 50 D1 queries a request on Free) were read from the
  Cloudflare docs the same day. The measurements are single runs of a few requests each, on one
  day, from one location.
- **Decision 15 (2026-12-01)** counted component use in `src/content` on this branch, which
  holds the same content as `main` 553cb617. The built-in blocks come from the EmDash docs
  source (working with content, blocks, sections, field types, Portable Text rendering
  components) and from the renderers in `packages/core/src/components`, both read at commit
  `0d1f63c`, where the package is at 1.7.0. npm shows 1.7.0 as published the same day. Not
  verified, and so in the spike: whether the built-in renderers pass this site's CSP and its
  accessibility checks; whether an SVG can be uploaded into a body image; and whether site CSS
  alone can restyle the built-in blocks in both themes.
- **Current Cloudflare spend:** the repository records USD 0 recurring (every plan states $0
  added, and `docs/setup.md` records Workers Free). Don's billing page was not checked.
- **The decision review of 2026-12-01** reread the EmDash docs source at commit `790e2c4` (no
  docs page had changed since `35d40a3`), the Astro docs through the Astro Docs MCP server, and
  the Cloudflare docs as raw Markdown. That settles the wording caveat above for the facts in
  "Answers and review findings". Three points there are inference, not documentation: that a
  Contributor cannot stage edits to a published entry; that a preview behind Access cannot use
  the edge cache; and that a production version stays unreachable on `workers.dev` once
  `preview_urls` is on. The spike checked the last two: previews are not edge-cached at all, with
  or without Access, and the third inference was wrong (question 14).

Key pages:
[EmDash on an existing project](https://docs.emdashcms.com/existing-project/),
[EmDash on Cloudflare](https://docs.emdashcms.com/deployment/cloudflare/),
[schema evolution](https://docs.emdashcms.com/deployment/schema-evolution/),
[route caching](https://docs.emdashcms.com/deployment/route-caching/),
[Astro route caching](https://docs.astro.build/en/guides/caching/),
[backups](https://docs.emdashcms.com/guides/backups/),
[why EmDash, and when it does not fit](https://docs.emdashcms.com/why-emdash/),
[Worker Previews](https://developers.cloudflare.com/workers/previews/),
[Previews resources and limitations](https://developers.cloudflare.com/workers/previews/resources/).
