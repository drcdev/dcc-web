# Contract: post rendering, lists and the assessment page

## Post page (`/writing/<slug>/`)

| Id | Rule |
|---|---|
| P1 | Parts in order as today (`PostLayout`): title card (draft notice on a preview, section name, title, summary, featured mark, meta: date, updated, reading time, topics, series marker), questions panel, body, footer (author card, views note, share), related posts |
| P2 | The title card has no assessment link (the `title-extra` slot is not filled) |
| P3 | Body is `<PortableText value={content} components={{ type: { table: BlockTable } }} />`; no other site renderer. Before rendering, the template numbers the table nodes in body order so `BlockTable` gets `label` "Table 1", "Table 2" … (spec FR-010a) |
| P4 | Body images get display widths for the post column, so `sizes` names the column, not the image's own width |
| P5 | The feature picture is drawn at the column width; no `alt` → `alt=""`; no picture → no hero image |
| P6 | Share image: 1200 px wide JPEG of the feature picture through the image endpoint; none → `public/og-default.png` |
| P7 | Reading time = `minutesForWords(words(extractPlainText(content)))`, at least 1 |
| P8 | Related posts: `selectRelated` (unchanged rule), published only, at most 3 |
| P9 | Topic pills from Categories only (`topicsFromTerms`); a category with a settings entry uses its name and colour; otherwise free-form; repeats once; one series marker |
| P10 | Questions panel present with the post's hash on a published post; absent on a preview |
| P11 | Readable with JavaScript off; no client script added |

## Built-in block styling (FR-011)

| Id | Rule |
|---|---|
| B1 | Site CSS (in `src/styles/`, one file for the built-in blocks) styles EmDash's code block with its file name, the table (through `BlockTable`), the captioned image, headings, lists, quotes and links in both themes |
| B2 | Caption colour in the dark theme uses the value slice 6 found (`--emdash-caption-color`, the page-local rule on `/built-in-blocks/`), moved into the real block CSS; contrast at least 4.5:1 in both themes |
| B3 | The code block uses the site's mono font; no highlighting, no copy button (accepted losses); long lines wrap (`white-space: pre-wrap`), so the body has no sideways scroll at 320 CSS px (spec FR-011) |
| B4 | `/built-in-blocks/` and the fixture post pages pass axe at 390 and 1280 px in both themes with zero CSP violations |

## Lists

| Id | Rule |
|---|---|
| L1 | Order: `date` newest first, existing tie-break; page size 12 |
| L2 | Landing selection: `selectLanding` unchanged |
| L3 | Home Recent writing: `selectRecent` unchanged |
| L4 | Home Start here and the About career step: named slugs resolved by published post, else redirect map (at most 3 hops), else left out (data-model section 4) |
| L5 | A query that errors (the content database unavailable) makes the route answer the site's error page (`src/pages/500.astro`) with a 5xx status and `no-store`, on every page that shows posts, the home page and About included; it never draws a short or empty list (spec FR-024e, FR-026). A missing or unusable value inside a returned entry is left out and the rest drawn (FR-013) |

## Self-assessment page (`/interactive/wayfinder/`)

| Id | Rule |
|---|---|
| A1 | Title, a short introduction written in the page, a link to the Wayfinder post (address from the assessment file's `post`), then the assessment |
| A2 | Questions, scoring, chart and result-link format unchanged; result links are `/interactive/wayfinder/#result=<version>.<YYYYMMDD>.<s1>-…-<s5>` |
| A3 | The result has one "Read the Wayfinder post" link; no per-mindset links |
| A4 | The printable sheet shows the post's address, not section addresses |
| A5 | Works without JavaScript to the same extent as today; CSP, accessibility and budget as other pages |
| A6 | No header or footer menu links to it; listed in the sitemap |
| A7 | The Wayfinder post's address with `#result=…` opens the post and shows no result (accepted loss) |

## Questions source (`/writing/<slug>/question-source.json`)

| Id | Rule |
|---|---|
| Q1 | Built from the published post only; a `_preview` parameter is ignored |
| Q2 | `text` from Portable Text: code blocks as `[code example]`, images dropped, paragraphs joined by a blank line, capped at `MAX_INPUT_CHARS` at a paragraph boundary |
| Q3 | `hash` = SHA-256 of `JSON.stringify([title, summary, JSON.stringify(content)])`; the post page renders the same hash |
| Q4 | The API reads it through the `ASSETS` stand-in in `src/lib/worker-entry.ts`, which sends only `/writing/<slug>/question-source.json` to the site handler and everything else to the real `ASSETS`; the caller still sends only `{ slug, hash, fresh }` |
