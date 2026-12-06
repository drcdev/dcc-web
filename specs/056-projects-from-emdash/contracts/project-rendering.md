# Contract: project story, index and body

Row ids go in test titles. Shapes are `data-model.md` section 2.

## Story page (`/projects/<slug>/`)

| Id | Rule |
|---|---|
| PS1 | the title is the page's only `h1` |
| PS2 | the header holds, in order: title, problem line, build links, status pill, theme pills (Tags only; categories ignored); a draft notice only on a preview; a retired project's note after the pills |
| PS3 | build links sit directly under the problem line in `<ul data-build-links>`, with today's wording: `Open the {demo title or title} demo`; `{stand-in label or "{title} on drc.dev"}` followed by `This is not a live demo.`; `Source code for {title}`. A demo hides the stand-in. Nothing is drawn when none is set |
| PS4 | retired note: `Retired. I no longer use or maintain this project.` then, when a replacement resolves, ` It was replaced by {name}.` with the name linked to the picked project's story, or to the https address for a named replacement, or unlinked when there is no address |
| PS5 | the body follows the header, drawn by `EntryBody.astro` (PB rows) |
| PS6 | the invitation follows the body: the project's sentence or `If you are working on a similar problem, I would like to hear about it.`, and the link `Tell me about a problem like {title}` to `/contact/?project=<slug>` |
| PS7 | story navigation: previous and next published story in index order; no link at an end |
| PS8 | the reading-progress bar and the title transition are as today (no JavaScript; the transition's style is under a CSP hash) |
| PS9 | `og:image` is a 1200 px JPEG of the sharing picture (`f=jpeg`), or the site default |
| PS10 | no part of the page reads `Astro.locals.emdash` or `Astro.locals.project` |

## Body (`EntryBody.astro`, shared with posts)

| Id | Rule |
|---|---|
| PB1 | headings, paragraphs, lists and links are EmDash's renderers, styled by `src/styles/built-in-blocks.css` in both themes |
| PB2 | tables are `BlockTable`: a focusable region named "Table 1", "Table 2" in body order, header cells as `th`, no `style` attribute |
| PB3 | bold text in a table cell is drawn bold and distinguishable without colour, in both themes and in forced colours (FR-011) |
| PB4 | a photo or screenshot is an `<img>` with its alt text, stored `width` and `height`, `loading="lazy"`, `sizes` naming the 1280 px column, and no visible caption when it has none |
| PB5 | a picture with no alt text is drawn with `alt=""` |
| PB6 | a diagram (SVG) is a `figure` with its `img` (alt, stored width and height, scales with the column, no sideways scroll at 320 px) and a visible `figcaption`; its `srcset`, when present, asks `/_image` only with `f=svg` and the page does not depend on a resize |
| PB7 | the drawn body has no `style` attribute, inline script or `on*` attribute |
| PB8 | caption colour meets 4.5:1 in both themes (slice 6's dark-theme value) |

## Projects page (`/projects/`)

| Id | Rule |
|---|---|
| PI1 | rows newest first by date, each with title, problem line, status, themes and list picture; the first row's picture eager, the rest lazy, at today's widths |
| PI2 | the theme filter shows only when more projects than `PROJECT_FILTER_THRESHOLD` are listed, lists each theme in use once, and works as today's island |
| PI3 | no published project → today's empty state |
| PI4 | a row whose list picture is missing is drawn without one |

## Start here project items (home page)

| Id | Rule |
|---|---|
| PH-S1 | a project item shows the published project's current title, its address and its reading time from the body |
| PH-S2 | a slug renamed in EmDash is followed to the new address (at most 3 hops); a missing, draft or looping slug leaves the item out and the rest of the page draws |
