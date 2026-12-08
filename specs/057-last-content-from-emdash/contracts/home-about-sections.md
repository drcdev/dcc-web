# Contract: Now, Start here, the career timeline and the assessment page

What a visitor's request gets. Every row is proved on the seeded server (port 4321 after FR-027) with
requests that send no cookies, unless the row names another layer. Shapes: `data-model.md`.

## Serving and caching (FR-001 to FR-003)

| Row | Request | Expected |
|---|---|---|
| SC1 | `GET /` | 200; `Cache-Tag` (or the adapter's equivalent the seeded specs already read) includes `pages`, `posts`, `projects`, `now`, `reading_paths` and both menu tags; the route-cache lifetime is 300 s with 60 s stale; no `Set-Cookie` |
| SC2 | `GET /about/` | 200; tags include `pages`, `posts`, `career_steps` and both menu tags; same lifetime |
| SC3 | Any of the three collections' reads fails (unit/component layer: reader throws) | the site's error page, 5xx, `no-store`, no cache tag; never a page with a section missing |
| SC4 | `GET /`, `GET /about/` | no draft Now, path, item, step or related post appears anywhere in the HTML (seeded drafts in `data-model.md` §6) |
| SC5 | Uncached home and About render, `EMDASH_QUERY_LOG=1` (measurement, once) | a fixed number of queries; recorded; ≤ 15 target, < 50 hard (FR-002a) |
| SC6 | Unit: 100 Now entries, 100 paths, 100 steps with 5 links each | one list query per collection, one link-table query in all (FR-002a) |

## Now (FR-004, FR-005)

| Row | Seeded state | Expected on `/` |
|---|---|---|
| HN1 | `now` published (2026-01-15), `now-older` published, `now-draft` draft (newer) | one `[data-now]` section; `Updated <time datetime="2026-01-15">` with today's date format; the four `<dt>` labels Working on, Reading, MBA research, AI experiments in that order with the entry's text |
| HN2 | as HN1 | `[data-now-open-to] p` is the sentence, a space, `<a href="/contact/">conversation</a>` and a full stop |
| HN3 | Unit/component: no entry | no `[data-now]`; the rest of the home page drawn |
| HN4 | Unit: two entries with the same `updated` | the one with the later `publishedAt` |
| HN5 | Component: empty `open_to` or label | no `[data-now-open-to]`; the topics drawn |
| HN6 | Component: `updated` unreadable | no "Updated" line; topics drawn |

## Start here (FR-006)

| Row | Seeded state | Expected on `/` |
|---|---|---|
| HS1 | paths in `data-model.md` §6 | exactly four `[data-reading-path]` sections, in order: `fixture-path-one` (1), `fixture-path-three` (2, title before "two"), `fixture-path-two` (2), `fixture-path-four` (3); `fixture-path-five`, `fixture-path-empty` and `fixture-path-draft` absent |
| HS2 | `fixture-path-one` | items in written order: `fixture-post-02`, the post `fixture-old-address` redirects to (current title and address), `every-part`; `fixture-missing-post` absent; `fixture-post-02` once |
| HS3 | `fixture-path-two` | the project `fixture-old-project` redirects to (`/projects/minimal/`, "Project ·" label), the `draft` project absent |
| HS4 | each item | `<li data-kind>` with the link, and the reading time text as today |
| HS5 | Unit: unknown `kind`, a loop, positions absent | the item left out; the path sorted last |

## Career timeline (FR-007 to FR-009)

| Row | Seeded state | Expected on `/about/` |
|---|---|---|
| HC1 | published steps 01 to 04, draft 05 | four steps, newest first by `start`; `04-newest-not-present` first, as the current role, its `next_move` not shown; `05-draft-step` absent |
| HC2 | `03-current-role` | its next move shown |
| HC3 | `02-second-role` | related posts in picked order, `every-part` once, the draft post absent; each links to its post with its current title |
| HC4 | `02-second-role` award with `http://` link | award name and year shown, no link |
| HC5 | categories | the filter offers the categories present (Leadership, Recognition, Volunteer as derived), filters with JavaScript on, and the full timeline shows with JavaScript off |
| HC6 | Unit: 50 steps, links in one read; a link to a post not in the published list | left out; order kept |

## Accessibility, visual and budget (US1 scenario 4, SC-005)

| Row | Layer | Expected |
|---|---|---|
| HA1 | a11y | `/`, `/about/`, `/interactive/wayfinder/` at 390 and 1280 px, light and dark: no axe violation, no CSP violation |
| HA2 | visual | `home-now-start-here-*` and `career-timeline-*` refreshed once if they move; `self-assessment-page-*` unchanged |
| HA3 | budget | home and About within the mobile budget, as today |

## Self-assessment (FR-014 to FR-016)

| Row | Layer | Expected |
|---|---|---|
| SA1 | Unit | `checkAssessment(wayfinder)` returns no problem; each broken copy returns a message naming its rule |
| SA2 | Unit | `statementSetVersion(wayfinder.shifts)` is `ec56a808` |
| SA3 | Integration | `/interactive/wayfinder/` shows the same title, introduction, scale, five shifts and fifteen statements, and links to `wayfinder.post` |
| SA4 | E2E | a result link made with version `ec56a808` opens the same result; answering all fifteen gives today's result and printable sheet |
| SA5 | Visual | `self-assessment-page-*` byte-identical |
