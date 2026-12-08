# The content model

This page describes everything the CMS (EmDash) will hold: six collections, two lists of terms
(EmDash's own Categories and Tags), two menus and two links between entries. It is written for the
person who edits in the admin and for whoever builds the templates. The model itself is
`seed/seed.json`. A test holds this page, the seed and the generated types file `emdash-env.d.ts`
equal, so a field cannot be added to one without the others.

The seed holds the model only. It has no posts, no pages, no categories or tags and no menu links.
The content arrived through the admin and one-off migration scripts, a collection at a time, in slices. The scripts were removed in slice 12, and their record is in git history. All six collections are filled and no content is left in files. Posts are filled (slice 8: the four real posts are in the production
database and the site draws them from it). Project stories are filled (slice 10: the site draws them from the database).
Pages and the two menus are filled (slice 9: the site draws every page and both menus from the database).
Career steps, reading paths and Now are filled (slice 11: the site draws them from the database).

Fixture content for the Playwright server lives in `seed/fixtures.json`, never in `seed/seed.json`.

## How to read this page

- **Draft and published** are EmDash's own states. They replace the `draft` and `visible` settings
  files have today. A visitor never sees a draft. Only Don publishes.
- **Address** is the part of the web address that names the entry. EmDash calls it the slug, and
  builds it from the title. A post at `/writing/why-audit-trails-matter/` has the slug
  `why-audit-trails-matter`.
- **Empty** says what the page does when the field has no value. A template leaves out what is
  missing and draws the rest of the page; it never fails on a missing value.
- **Rule** is what the admin checks when you save. A field with no rule accepts any value.
- **Body** is rich text made of EmDash's built-in blocks only: headings, paragraphs, lists, quotes,
  tables, code, pictures and links. There is no plugin and no custom block.
- **Pictures** carry their alt text and caption on the picture itself, in the media library.
- **SEO** (the title and description search engines show) is an EmDash feature that is on for posts,
  pages and projects. It is not repeated as fields below.
- **Search, comments and scheduling** are off on every collection. The site has no search, takes no
  comments, and has no timer to publish later.
- **Lost rules.** Some rules the files enforce today cannot be written as a field rule. Each is
  numbered in "Lost rules" at the end, with what covers it now. A number in a table below points there.

## Posts (`posts`)

Long-form writing at `/writing/<address>/`. Filled in slice 8: the post files are gone, and every post is an
entry in the admin.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The post's heading, its place in listings and the browser tab. | A post needs one. | Required. At least one character. |
| `summary` | One or two sentences under the title in listings, in the feed and on the post's share card. Not the same as the description of a page (see "How similar fields differ"). | A post needs one. | Required. |
| `date` | The date shown on the post and the date posts are sorted by. It is not the day Don published, which EmDash keeps separately and does not show. | A post needs one. | Required. A calendar date and time picked in the admin. |
| `updated` | "Updated" date shown beside the date after a change. | No "updated" line. | Optional. Rule lost: not before `date` (1). |
| `feature_image` | The large picture at the top of the post and on its card. | No picture. | Optional. Rule lost: alt text required (6). |
| `featured` | Marks the post for the featured spot on the home page. | Not featured. | Yes or no. Starts as no. |
| `content` | The post's text. | An empty post. | Built-in blocks only. |

A post's topics are its Categories (`category`), not a field. Rules lost: at least one topic (2),
no topic twice (3), at most one series (4), spelling check (5).

How the pages cope with the rules that are lost on live posts:

- A post's topics come from its Categories only; its Tags are ignored. A Category with an entry in
  `src/config/topics.ts` takes that entry's name, colour, description and series flag. Any other Category
  is a free-form topic, shown with the site's neutral pill colour and the label saved in the admin. A
  Category whose address is `drift` or `convergence` is that series, and its old topic address
  forwards to the series page.
- A post with no Category shows no topic pill. The same Category twice is shown once. Two series on one
  post show one series marker, the first in the order of `src/config/topics.ts`. None of these fails a page.
- A feature picture with no alt text is drawn as decorative, so the page still passes the accessibility
  check (lost rule 6). That is a safety net: each migrated picture carries its alt text, and Don adds
  it in the media library for a new picture.
- An "updated" date before the date is shown as written; the admin does not stop it (lost rule 1).
- Body headings should start at level 2 and skip no level, because the title is the page's only level-1
  heading. The page does not change what Don writes (lost rule 32).

Reserved addresses: a post cannot use `all`, `drift`, `convergence`, `topics` or `rss.xml` as its
address, because those are listing, series, topic-index and feed addresses under `/writing/`. The page
for that address wins, so such a post is unreachable and the site leaves it out of every list, the
feed and the sitemap. Nothing checks this when Don saves, because EmDash cannot without a plugin, so
Don avoids those addresses.

A career step's `related_posts` and a reading path's items name a post by its plain address (for
example `starting-something-new`), not by an id. A post that is not published, or no longer exists, is
left out and the rest of the page is drawn. A post whose address changed is followed through the redirect
EmDash records, so the link stays.

The body is EmDash's built-in blocks only (see "How to read this page"). Writing, previewing and publishing a post
is in `docs/operations.md`, "Writing and publishing a post".

## Pages (`pages`)

Pages with an address of their own: Home, About, Contact, Work with me, privacy pages. Filled in
slice 9. A page has no automatic address. Its `path` is its address. Every page is drawn on request by
one route, with the layout its `template` names, and is cached at the edge.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The page heading and the browser tab. | A page needs one. | Required. |
| `description` | One sentence under the heading and in search results. | A page needs one. | Required. |
| `path` | The page's whole address, for example `/about/` or `/privacy/tempo/`. The address EmDash makes from the title cannot hold a slash, so it is only the entry's name in the admin (for example `privacy-tempo`). | A page needs one. | Required. Unique. Lower-case words joined by hyphens, each ending in a slash. Refused when it starts with `writing`, `projects`, `interactive`, `api`, `files`, `404`, `500` or `pages`, which code routes own. |
| `template` | Which page layout draws it: `default`, `home`, `about` or `contact`. | `default`. | Required. One of the four. |
| `share_image` | The picture shown when the page is shared. | The site's default share picture. | Optional. Rule lost: alt text required (9). |
| `feature_image` | A large picture at the top of the page. | No picture. | Optional. Rule lost: alt text required (9). |
| `intro_photo` | The photo on the home page's introduction card. | The card leaves it out. | Optional. Rule lost: alt text required (9). |
| `intro_name` | The name on the introduction card. | The card leaves it out. | Optional. |
| `intro_tagline` | The line under the name. | Left out. | Optional. |
| `intro_bio` | The short paragraph on the card. | Left out. | Optional. |
| `intro_link_label` | The words on the card's first button. | The button is left out. | Optional. |
| `intro_link_url` | Where the first button goes: an address on this site or an https address. | The button is left out. | Optional. Must start with one slash or with `https://`. |
| `intro_second_link_label` | The words on the second button. | Left out. | Optional. |
| `intro_second_link_url` | Where the second button goes. | Left out. | Optional. Same rule as the first button. |
| `contact_note` | A note beside the contact form. | No note. | Optional. |
| `content` | The page text. | An empty page. | Built-in blocks only. |
| `content_after` | On the About page only: the text that follows the career timeline. | Nothing after the timeline. | Built-in blocks only. |

- Each template uses some fields and ignores the rest. `default` uses the title, description,
  feature picture and body. `home` also uses the intro fields. `about` also uses `content_after`.
  `contact` also uses `contact_note`.
- The intro fields are all optional. Today the introduction is all or nothing, and that rule is
  lost (7). The home page draws the card with whatever is filled in.
- Menus replace the page settings that put a page in the header or footer. See "Menus".
- The home page must always be published. Nothing checks it now (8). With no published page at `/`,
  the home address answers the not-found page and the rest of the site works.
- **Draft and published.** A page's `visible` and `draft` settings are now EmDash's two states. A draft
  answers the not-found page to everyone, and is in no menu, no sitemap and no cache tag. Don opens it
  through the admin's preview button, a signed link at `/pages/<id>/` that lasts an hour and shows the
  page by its template with a draft notice and a no-index signal.

**Reserved page addresses.** The first word of a path may not be `writing`, `projects`, `interactive`,
`api`, `files`, `404`, `500` or `pages`, because code routes own those addresses. The list is
`PAGE_RESERVED_SEGMENTS` in `src/lib/content-model.ts`, the stored rule in `seed/seed.json` matches it, and a
test fails if a new route under `src/pages` has a first word that is not in it. The admin refuses a path that
starts with one.

**Addresses Don keeps.** These stay as they are because other sites, search engines and the site itself link to
them: `/` (home), `/contact/` (the contact page, which the home page's Now section links to)
and `/privacy-policy/` (linked from the contact form). `/about/`, `/work-with-me/`, `/terms-of-use/`,
`/technology/` and `/privacy/tempo/` are the others the site uses today. Changing a page's path leaves menu
links to the page correct (they follow the path) but does not forward the old address.

**Redirect sources to avoid.** An old address that the site forwards (`src/config/redirects.ts`) wins over a
page at the same address, so the page would be unreachable and the sitemap leaves it out. Do not give a page
the address `/drift/`, `/convergence/`, `/news/`, `/contact-thank-you/` or `/cookie-policy/`, or one of the
three old post addresses under `/drift/`, `/convergence/` and `/news/` in that file. Nothing checks this on
save; it is a follow-up if it matters.

**What a page body uses.** The body (`content`, and `content_after` on About) is EmDash's built-in blocks:
paragraphs, headings, block quotes, bulleted and numbered lists, links and inline marks, captioned
pictures, code blocks with a file name and tables. The isolated HTML block and embeds are not used, as for
posts: no body may bring a `style` attribute, inline script or inline event handler onto a public page, and
a test draws every one of these blocks to prove it. The special sections the old page files used (`SideImage`,
`Lead`, `CallToAction`, `WideImage`, `FullImage`) are gone. A picture beside text is now a picture followed by
text, and the migration tool turned About's three Recognition entries into that.

**Headings.** The page title is the only level-1 heading. Start the body at level 2 and skip no level. The
page draws what Don writes, so a level-1 heading in the body is drawn as one (lost rule 32).

**Job title.** Don's job title appears only on the About page. Everywhere else, describe what he leads. No test
checks the pages any more, because they are in EmDash, so the care is Don's when he edits.

## Project stories (`projects`)

A project's four-part story at `/projects/<address>/`. Filled in slice 10. The page is drawn on request
from the entry, like a post.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The project's name. | A project needs one. | Required. |
| `problem` | The one-line problem under the title and on the project's card. Shorter than a description (see "How similar fields differ"). | A project needs one. | Required. One sentence of at most 140 characters ending in `.`, `?` or `!`. A decimal such as 1.5 is fine; text such as "e.g. this" ahead of more words is refused. The rule is written in the field's label, so it shows before you save. |
| `description` | A short paragraph for search results and the share card. | A project needs one. | Required. |
| `project_status` | Where the project stands: shipped, experiment, in-progress or retired. Shown as a label on the card and page. | A project needs one. | Required. One of the four. |
| `date` | The date the project is sorted by and shown with. | A project needs one. | Required. |
| `list_image` | The picture on the project's card in the list. | A project needs one. | Required. Photos and PNG only, not SVG. |
| `list_image_description` | What a diagram shows, when the card picture is a diagram. | Left out. | Optional. Rule lost: required when the card picture is a diagram (18). |
| `share_image` | The picture shown when the page is shared. | The site's default. | Optional. |
| `demo_url` | A live demo on drc.dev. | No demo link. | Optional. An https address on drc.dev or one of its subdomains. |
| `demo_title` | The words on the demo link. | A standard label. | Optional. |
| `stand_in_url` | A page that stands in for a demo that does not exist, such as a recording. | No link. | Optional. An https address. |
| `stand_in_label` | The words on that link. | A standard label. | Optional. |
| `source_url` | The public source code. | No link. | Optional. An https address. |
| `invitation` | The closing invitation. | The standard sentence. | Optional. |
| `replaced_by` | For a retired project: which project on the site replaced it. | No replacement shown. | Optional. One project only. Rule lost: the project exists and is not itself (17). |
| `replaced_by_name` | The name of a replacement that is not on the site. | Left out. | Optional. |
| `replaced_by_url` | An https address for that replacement. | Left out. | Optional. An https address. |
| `diagram` | Where a diagram is uploaded. | No diagram. | Optional. SVG or PNG. This is the only field on the site that takes SVG. |
| `content` | The story: the four parts and the options table. | An empty story. | Built-in blocks only. |

- A project's themes are its Tags (`tag`). Rules lost: one to four themes (11) and spelling
  variants (12). The page shows each tag once, however many there are, and none when there are none.
- Rules lost across fields, and how each is covered now: demo or stand-in but not both (13), the demo
  link is drawn and the stand-in left out; a replacement only when retired (14), a replacement on an
  unretired project is ignored; a project or a name but not both (15), the picked project wins; a link
  only with a name (16), an address with no name is ignored; alt text on pictures (19), a picture with
  none is drawn as decorative; the shape of the story, which is four parts in order and one options
  table (20), accepted: nothing checks it, and the reusable section starts a story in the usual shape.
- The problem line keeps its stored rule (one sentence, at most 140 characters, ending in `.`, `?` or
  `!`). EmDash's refusal says only that the field does not match the format, so the rule is also written
  in the field's label. The label was the one model change of slice 10. It was applied to each database by a
  one-off script (removed in slice 12), not by the seed.
- The reusable section `project-story` (in the seed, so a new database has it) holds the four level-2
  headings (Problem, Options, Build, Lessons) and an empty comparison table. Inserting it from the
  Sections library starts a new story. Nothing keeps a story to that shape.
- A retired project names its replacement with the Replaced by picker (`replaced_by`) or, for one that is
  not on the site, with `replaced_by_name` and an optional https `replaced_by_url`.
- Pictures for the story go in the body, from the media library. There is no field per picture.
- To use a diagram, upload it through `diagram`. The media library then holds it and the body can
  place it. The library refuses SVG anywhere else.
- The old file settings became these fields: `status` is `project_status` (EmDash reserves `status`),
  `visual` is `list_image`, `image` is `share_image`, `themes` are Tags, and `visuals` has no field,
  because pictures sit in the body and diagrams are uploaded through `diagram`. `draft` is EmDash's draft
  state. The remaining keys kept their names, in snake case where they have two words.

## Career steps (`career_steps`)

One role on the career timeline on the About page. Filled in slice 11, and drawn on request. Not a page of its own.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `role` | The job title for this step. | A step needs one. | Required. At most 120 characters. |
| `organization` | The employer or organization. | A step needs one. | Required. At most 120 characters. |
| `start` | The month the step began, such as `2021-03`. Text, because it names a month and not a day. | A step needs one. | Required. Year, hyphen, month. |
| `end` | The month it ended, or `present`. | A step needs one. | Required. Same shape, or `present`. Rule lost: not before `start` (21). |
| `scope` | What the role covered. Shown under the role. Different from `decision` and `changed` (see "How similar fields differ"). | A step needs one. | Required. At most 300 characters. |
| `decision` | A decision made in the role. | Left out. | Optional. At most 300 characters. |
| `changed` | What changed because of it. | Left out. | Optional. At most 300 characters. |
| `wish` | What Don wishes he had known. | Left out. | Optional. At most 300 characters. |
| `next_move` | Why he moved on. | Left out. | Optional. At most 300 characters. Rule lost: only the current role has no next move (25). |
| `achievements` | A list of short items. | No list. | Each item needs text. Rule lost: 200 characters each (22). |
| `leadership` | A list of short items about leading. | No list. | Each item needs text. Rule lost: 200 characters each (22). |
| `awards` | A list of awards, each with a name, a year and an optional link. | No list. | Name and year required. Rules lost: name at most 200 characters (22); link is https only (23). |
| `related_posts` | Posts that relate to this step. | No links. | Any number of posts. Rule lost: no post twice, no draft post (24). |
| `volunteer` | Marks a volunteer step so the timeline filter can show it. | A paid step. | Yes or no. Starts as no. |

- There is no position field. Steps are ordered as today: newest `start` first, and the newest is
  the current role. Rule lost: only one current role (25).

## Reading paths (`reading_paths`)

A "start here" path on the home page. Filled in slice 11, and drawn on request.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The path's name. | A path needs one. | Required. |
| `description` | One sentence under the name. A path's description, not a page's (see "How similar fields differ"). | A path needs one. | Required. One sentence of at most 160 characters, ending in a full stop. |
| `position` | Where the path sits among the paths, from 1 to 4. | A path needs one. | Required. A whole number from 1 to 4. Rule lost: two paths at one position, more than four paths (28). |
| `items` | The posts and projects on the path, in reading order. Each is a kind (post or project) and that entry's address. | A path needs one to five items. | One to five items, each with both parts. Rules lost: the entry exists (26); no entry twice (27). |

- Items are a kind and an address, not a picker, because a path mixes posts and projects in an order
  that matters, and a reference field points at one collection only. The cost: the editor types the
  address. An entry whose address was changed is still found through its earlier address (the way the
  post and project pages follow a rename). The home page drops an item it cannot find.

## Now (`now`)

The Now section on the home page. Filled in slice 11, and drawn on request. EmDash cannot limit a collection to one entry,
so the template shows the newest published one and copes with none or several (29).

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `updated` | The date shown as "Updated". | An entry needs one. | Required. Rule lost: not in the future (30). |
| `working_on` | One line: what Don is working on. | An entry needs one. | Required. One line of at most 200 characters. |
| `reading` | One line: what he is reading. | An entry needs one. | Required. One line of at most 200 characters. |
| `mba_research` | One line: his MBA research. | An entry needs one. | Required. One line of at most 200 characters. |
| `ai_experiments` | One line: the AI experiment he is running. | An entry needs one. | Required. One line of at most 200 characters. |
| `open_to` | The sentence about what he is open to. Today this is the body. | An entry needs one. | Required. |
| `open_to_link_label` | The words that link to the contact page. The template makes the link itself, so it cannot break. | An entry needs one. | Required. |

- Today's rule that the body is one paragraph is replaced by two fields (31).

## Taxonomies

Lists of terms an editor picks from. These are EmDash's own Categories and Tags, which it creates on
every database. The seed keeps their built-in names, labels and shapes: Categories can have parent
terms and Tags cannot. It changes one thing: each is attached to projects as well as posts. They
start with no terms, so slices 8 and 10 add them.

| Name | Used by | What it is |
|---|---|---|
| `category` | posts, projects | Categories. A post's topics go here. Each term's address is the topic's address. Colour, description and series flag stay in `src/config/topics.ts`. |
| `tag` | posts, projects | Tags. A project's themes go here. One term per theme, with one spelling and one address. |

- Both lists are on both collections, so the CMS does not stop a post having a tag or a project
  having a category. Today a post has no themes and a project has no topics. That rule is not
  numbered below. Slice 8 makes the post pages read categories only, and slice 10 makes the project
  pages read tags only, so a stray term shows nowhere.
- There is no custom taxonomy. Don chose the built-in lists on 2026-12-02 to keep the model close to
  stock.

## Menus

Menus start with no links in the seed. Since slice 9 the site draws its header and footer from them, and the real
links were moved in by a one-off script in slice 9 (removed in slice 12). They replace the settings that place a page in the header or footer.

| Name | What it is |
|---|---|
| `header` | The links in the site header. |
| `footer` | The links in the site footer. |

Order is the menu's own drag order. Rule lost: two links cannot share a position (10).

A link to a page follows the page's path, so a changed path needs no edit in the menu; a link to a page that is a draft or
no longer exists is left out, an outside `https://` link and a custom address are kept as written, and a child link is drawn
flat after its parent. Saving a menu clears its cache tag, so the change shows on every page within about a minute (six minutes
at worst). An empty menu draws no list.

## Relations

Two links between entries, each set up in the seed and used by one field.

| Name | Joins | Used by |
|---|---|---|
| `project_replacement` | A retired project to the project that replaced it. A retired project has at most one replacement. | `projects.replaced_by` |
| `career_posts` | A career step to its related posts. | `career_steps.related_posts` |

EmDash accepted the project-to-project link, so the plan's fallback (the replacement's address typed
as text) is not used.

## How similar fields differ

- **A post's `summary` and a page's or project's `description`.** The summary is for readers: it sits
  under the title in listings. A description is for search results and share cards.
- **A project's `problem` and its `description`.** The problem is one sentence shown on the card. The
  description is a longer paragraph that is not shown on the page.
- **A career step's `scope`, `decision` and `changed`.** Scope says what the role covered. Decision
  says one choice made in it, and changed says what came of that choice.
- **`share_image`, `feature_image` and `list_image`.** The share image appears only when the page is
  shared. The feature image sits at the top of the page. The list image sits on a project's card.
- **A post's `date`, `updated` and EmDash's publish date.** `date` is shown and sorts. `updated` is
  shown after a change. The publish date records when Don pressed publish and is not shown.

## What a body may contain

A body is rich text made of EmDash's built-in blocks, drawn by EmDash's own `<PortableText>` and styled by site CSS.
The site adds no custom block and no plugin, and the one renderer it has is for tables (below). A page template may still place a single-use
widget beside a body (the home page's Now, Start here and Recent writing, About's career timeline and the contact
form). One exception is allowed: if a built-in block fails the strict CSP or the accessibility gate, that one block
gets a site renderer, because those gates outrank this rule. Tables are that exception: the built-in table failed
the strict CSP, so the site's `BlockTable` draws every table.

What a writer has, and does not have:

| Content | What is used |
|---|---|
| A picture with a caption | The built-in image block. The alt text and caption are on the picture in the media library. |
| Code | The built-in code block, with a file name when the code has one. It has no syntax highlighting and no copy button. |
| A table | The built-in table block, drawn by the site's `BlockTable` as a labelled scroll region that takes keyboard focus. A wide table scrolls inside it. |
| A heading | A built-in heading. It has no id, so a link to a heading opens the page at the top. |
| A lead paragraph, a button, a side image | An ordinary paragraph, an ordinary link and an ordinary image. |
| Inline HTML and footnotes | Not available in the editor. |
| A project story | One plain body after a short form for the settings. The four parts are ordinary headings, the comparison is an ordinary table and the pictures sit in the text. |
| A project diagram | Uploaded through the project's `diagram` field, which also puts it in the media library. The six existing diagrams carry their own Inter glyphs. |
| The self-assessment | Its own page, a code route. The Wayfinder post links to it in plain prose. |

The four answers that settled this:

- A project story is one plain body, with a short form for the settings.
- Project diagrams live in the media library.
- The self-assessment has its own page.
- No earlier renderer is kept except the table: EmDash draws code, images and headings, and the site's `BlockTable` draws tables.

## What stays in code

- The self-assessment definition: `src/data/assessments/wayfinder.ts` (slice 11). Its statement-set version is unchanged, so a result link made earlier still opens.
- Topic colours, descriptions and series flags (`src/config/topics.ts`), and the series images.
- Blog settings (`src/config/`).
- The title of the writing and projects landing pages. The code routes own their headings. The menu
  label comes from the menu link.

## From files

Every setting a file collection has today, and where it goes. The first column is the collection and
the setting.

| Today | Becomes |
|---|---|
| `career.role` | Field `role` of `career_steps` |
| `career.organization` | Field `organization` of `career_steps` |
| `career.start` | Field `start` of `career_steps` |
| `career.end` | Field `end` of `career_steps` |
| `career.scope` | Field `scope` of `career_steps` |
| `career.decision` | Field `decision` of `career_steps` |
| `career.changed` | Field `changed` of `career_steps` |
| `career.wish` | Field `wish` of `career_steps` |
| `career.nextMove` | Field `next_move` of `career_steps` |
| `career.achievements` | Field `achievements` of `career_steps` |
| `career.leadership` | Field `leadership` of `career_steps` |
| `career.awards` | Field `awards` of `career_steps` |
| `career.posts` | Field `related_posts` of `career_steps` |
| `career.volunteer` | Field `volunteer` of `career_steps` |
| `readingPaths.title` | Field `title` of `reading_paths` |
| `readingPaths.description` | Field `description` of `reading_paths` |
| `readingPaths.position` | Field `position` of `reading_paths` |
| `readingPaths.items` | Field `items` of `reading_paths` |
| `now.updated` | Field `updated` of `now` |
| `now.workingOn` | Field `working_on` of `now` |
| `now.reading` | Field `reading` of `now` |
| `now.mbaResearch` | Field `mba_research` of `now` |
| `now.aiExperiments` | Field `ai_experiments` of `now` |
| `assessments.title` | Stays in code: the self-assessment definition |
| `assessments.intro` | Stays in code: the self-assessment definition |
| `assessments.post` | Stays in code: the self-assessment definition |
| `assessments.scale` | Stays in code: the self-assessment definition |
| `assessments.shifts` | Stays in code: the self-assessment definition |

## Lost rules

Today's file schemas and checks stop a bad entry at build time. A CMS field can check only the
rules in the tables above, so these rules are lost. Each row says who covers it now: the **Editor**
(Don's care when editing), the **Template** (the page leaves out what it cannot use and draws the
rest), **Replaced** (the model makes the rule unnecessary), or a later slice that decides. The guarantee
is the number in "Lost guarantees" below that the rule belongs to.

| # | Collection, field | Rule lost | Guarantee | Covered by |
|---|---|---|---|---|
| 1 | posts, `updated` | not before `date` | 1 | Editor |
| 2 | posts, topics (Categories) | at least one topic | 1 | Template (no topic pill shown); done in slice 8 |
| 3 | posts, topics (Categories) | no topic twice | 1 | Template (each term shown once); done in slice 8 |
| 4 | posts, topics (Categories) | at most one series | 1 | Template (one series marker, the first in topic-settings order); done in slice 8 |
| 5 | posts, topics (Categories) | near-miss typo check | 1 | Replaced: terms are picked from the list |
| 6 | posts, `feature_image` | alt text required | 1 | Template: a picture with no alt text is drawn as decorative (settled in slice 8) |
| 7 | pages, intro fields | all or nothing | 1 | Template, done in slice 9 (leaves out what is missing, and a button with only one of its label and address) |
| 8 | pages, home | always visible | 2 | Editor (the home page is published); with none at `/` the home address answers the not-found page |
| 9 | pages, `share_image`, `feature_image`, `intro_photo` | alt text required | 1 | Template, done in slice 9 (a picture with no alt text is drawn as decorative) |
| 10 | menus | positions cannot clash | 2 | Replaced: the menu's own order |
| 11 | projects, themes (Tags) | one to four themes | 1 | Template (shows the tags it has); done in slice 10 |
| 12 | projects, themes (Tags) | no spelling variant twice | 1 | Replaced: terms are picked from the list |
| 13 | projects, demo and stand-in | not both | 1 | Template (draws the demo, leaves out the stand-in); done in slice 10 |
| 14 | projects, replacement | only when retired | 1 | Template (ignores a replacement unless retired); done in slice 10 |
| 15 | projects, replacement | a project or a name, not both | 1 | Template (the picked project wins); done in slice 10 |
| 16 | projects, `replaced_by_url` | only with a name | 1 | Template (ignores an address with no name); done in slice 10 |
| 17 | projects, `replaced_by` | the replacement exists and is not the story itself | 2 | Relation picker; template draws the note without a replacement it cannot resolve; done in slice 10 |
| 18 | projects, `list_image_description` | required when the list picture is a diagram | 1 | Editor |
| 19 | projects, `list_image`, `share_image`, `diagram` | alt text required | 1 | Template (a picture with no alt text is drawn as decorative); done in slice 10 |
| 20 | projects, body | four parts in order, one picture per part, one options table with one chosen option | 4 | Accepted: nothing checks a story's shape; the reusable section `project-story` starts one in the usual shape (slice 10) |
| 21 | career_steps, `end` | not before `start` | 1 | Editor; settled in slice 11 (the template draws what is saved) |
| 22 | career_steps, `achievements`, `leadership`, `awards.name` | at most 200 characters | 1 | Editor; settled in slice 11 (the template draws what is saved) |
| 23 | career_steps, `awards.link` | https only | 1 | Template, settled in slice 11 (an `http://` award is shown without a link; `career-timeline.spec.ts`, `career-view.test.ts`) |
| 24 | career_steps, `related_posts` | no post twice, no draft post | 2 | Template, settled in slice 11 (drops repeats and unpublished posts) |
| 25 | career_steps | one current role, with no next move | 2 | Editor; template, settled in slice 11 (the newest step is the current role and its next move is left out; `career-timeline.spec.ts`) |
| 26 | reading_paths, `items` | each item exists | 2 | Template, settled in slice 11 (drops it) |
| 27 | reading_paths, `items` | no item twice | 2 | Template, settled in slice 11 (`reading-path-view.test.ts`) |
| 28 | reading_paths | at most four paths, one per position | 2 | Template, settled in slice 11 (shows at most four, by position) |
| 29 | now | exactly one entry | 2 | Template, settled in slice 11 (the newest published entry is drawn, and no section with none; `now.test.ts`, `Now.test.ts`) |
| 30 | now, `updated` | not in the future | 1 | Editor; settled in slice 11 (the date shown is the one saved) |
| 31 | now, body | one paragraph | 1 | Replaced: two fields |
| 32 | every body | no level-1 heading | 1 | Editor for posts, projects and pages (the body is drawn as written); see "Pages" for the heading advice |
| 33 | every body | alt text on every image | 1 | Template for posts, projects and pages (a picture with no alt text is drawn as decorative) |
| 34 | every image | the file exists | 1 | Template drops a missing image |
| 35 | every date | a real calendar date written one way | 1 | Replaced: the date picker |

## Lost guarantees

Each row is something the file-based site guaranteed that the CMS does not, with what covers it now. The **Guarantee**
column of "Lost rules" above holds a number from "Guarantees about content" (1, 2 or 4), so a lost rule points to the
guarantee it belongs to. "Accepted"
means nothing covers it.

### Guarantees about content

| # | Before the move | Now | Covered by |
|---|---|---|---|
| 1 | Invalid content failed the build with a message naming the file: about 30 rules, among them strict schemas, real dates, topic typos, duplicate addresses, missing images, no level-1 heading and alt text on every image. | A bad edit is caught only if a field rule catches it on save. Fields support required, length, pattern, range, unique and fixed options. Anything else can reach the live page. | Field rules for what they cover. Templates leave out what they cannot use and never fail. The rest is accepted. |
| 2 | Cross-entry rules: a reading path could not name a missing post, a career step could not link a draft, a retired project's replacement had to exist, menu positions could not clash, at most four paths, exactly one Now entry. | Relations stop a link to a missing entry in the editor, but not a link to a draft. | Templates drop what they cannot resolve. Accepted otherwise. |
| 3 | A page address could not collide with a code route. | A page address could shadow a route, or a route a page. | Reserved addresses are a field rule (`PAGE_RESERVED_SEGMENTS`). |
| 4 | Project stories were checked for shape: four parts in order, one options table, one chosen option, Yes, Partly or No in every cell. | Not checked. The parts, their order, the table and the chosen option are habits. | The reusable section `project-story` starts a story in the usual shape. The shape is written in `docs/writing.md`. Accepted otherwise. |
| 5 | Wayfinder: the post's From and To lines and Practical Application paragraphs had to equal the assessment data, and its anchors had to match its headings. | Not checked. The paragraphs are written twice, once in the post and once in the assessment data, and the anchors are gone. | A unit test on the data module, which stays in code. The post text is accepted as unchecked. |
| 6 | Unused images, stray image folders and draft-only assets were detected or pruned at build. | Unused media stays in the bucket until removed by hand. | Accepted. |

### Review, history and recovery

| # | Before the move | Now | Covered by |
|---|---|---|---|
| 7 | Every content change was a pull request that Don approved, with a branch preview of what would ship. | A change is live when Don presses Publish. There is no pull request and no CI run. | Only Don publishes. A signed preview link shows a draft on the real site first. |
| 8 | Git history, blame and diff for every sentence, and `git revert` undid a change. | EmDash keeps revisions per entry. Saving a draft of a published entry puts its SEO fields and taxonomy terms live at once, and revisions do not record them (emdash#4028, open). | Backups (`docs/operations.md`). Accepted otherwise. |
| 9 | One commit could change a template and the content it needs, and one revert restored both. | Code and content change separately. Restoring the database to a point in time rewinds all content, not one entry. | Order the work so content comes first and code second. Accepted. |
| 10 | The content model was code, reviewed like code. | The model lives in each database, so environments can drift. | The committed baseline (`seed/seed.json` and the generated types) and the routine "Changing the content model on production" in `docs/operations.md`. Drift remains possible. |
| 11 | Content was in the repository, so an agent could read, search and edit it with no credentials, and Don could write offline. | Reading content needs the site and a token. There is no offline writing. | `pnpm content:pull` for local reading. |

### Writing features

| # | Before the move | Now | Covered by |
|---|---|---|---|
| 12 | Thirteen components could be placed anywhere in a body. | None can. Single-use widgets sit in their template, and everything else is standard prose or a built-in block. | "What a body may contain". |
| 13 | Inline HTML in prose and footnotes. | Not available in the editor. HTML blocks exist but strip `style` and scripts. | Accepted. |
| 14 | Code was highlighted at build and took a caption and a copy button. | One colour of text, a `language-*` class and a file name. | A caption that named a file is the file name. Accepted otherwise. |
| 15 | Heading ids came from Astro's slugger. | Built-in headings have no ids. | Accepted. No published content links to a heading. |
| 16 | Project stories were written as plain Markdown. | They are rich text in one body, after a short form for the settings. | A change of habit, not a loss of output. |
| 17 | Diagrams were made by a script, held to 16 KB by tests and reviewed in a pull request. | A diagram is an uploaded picture, with no script, no size cap and no review. | Accepted. A new diagram has to carry its own fonts or be exported as an image. |
| 18 | The contact page's note and privacy link were written in MDX with exact markup. | The contact template owns that markup, and the note is a text field. | Template code. |

### Body content

| # | Before the move | Now | Covered by |
|---|---|---|---|
| 35 | Each part of a project story was a section with a picture beside it, and the comparison had a tick, a tilde or a cross beside each answer, a "Chosen" label and a caption. | One column of prose. The comparison is a plain table with each answer as a word and the chosen option in bold. | Site CSS styles the table that `BlockTable` draws. Accepted. |
| 36 | The self-assessment sat inside the Wayfinder post. | The assessment has its own page, and the post links to it. A result link shared before the move opens the post and shows no result. | Accepted. New result links point at the new page. |
| 37 | A wide table scrolled inside a labelled region that took keyboard focus, and body images were served at widths tuned to the budget. | The site's `BlockTable` draws a table as a labelled scroll region that takes keyboard focus, and EmDash's image block chooses its own widths. | A block that fails the strict CSP or the accessibility gate gets a site renderer; the table did, and `BlockTable` is covered by the accessibility and component tests. |
| 38 | The markup of every block in a body was this site's code and changed only in a reviewed pull request. | The markup and default styles of code and images come from EmDash and can change in a minor release; the table's markup is the site's `BlockTable`. | The fixture seed holds one of each built-in block in use, so the visual, accessibility and CSP checks run on them at every upgrade. |

Guarantees about serving, performance, security, previews and workflow are written as current fact in
`docs/operations.md`, `docs/setup.md` and `docs/testing.md`. The guarantees kept here keep their original numbers, so 19
to 34 are absent on purpose.
