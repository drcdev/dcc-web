# The content model

This page describes everything the CMS (EmDash) will hold: six collections, two lists of terms
(EmDash's own Categories and Tags), three menus and two links between entries. It is written for the
person who edits in the admin and for whoever builds the templates. The model itself is
`seed/seed.json`, which is EmDash's own export of the model, written by
`scripts/operations/model-change.ts baseline` (see `docs/operations.md`, "Changing the content model on
production"). The types file `emdash-env.d.ts` is EmDash's generator output for that seed. Tests hold the
three equal: the seed round trip and the types comparison are generated, and only the field names on this page
are kept by hand, checked against the seed. A field cannot be added to one without the others.

The seed holds the model only. It has no posts, no pages, no categories or tags and no menu links.
All content is in the database and none is in files. The site draws it from there on request.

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
- **Pictures** carry their alt text and caption on the picture itself, in the media library. A template drops a
  picture whose file is missing.
- **SEO** is an EmDash panel on posts, pages and projects (title, description, share image, canonical address
  and noindex). It is not repeated as fields below, and the site reads it. A panel title changes the browser
  tab and the share title only (the site name stays on the end; the heading on the page stays the entry's
  title). A panel image is sized to a 1200 px JPEG for sharing; if it cannot be used, the site falls back as if
  it were empty. Type a canonical as a path such as `/about/`, not as the bare site address. Noindex adds
  `noindex` to the page and takes the entry out of the sitemap, and so does a canonical that names a different
  address. The entry stays in listings, the feed and topic pages. The panel can add `noindex` but never removes
  the site's own for drafts and previews. When a panel value is empty, the site falls back by collection:
  a post to its `summary`; a page to its `description` field; a project to its `description` field, then its
  `problem`; each then to the site default. Panel values are not revisioned (see `docs/writing.md`, "Drafts").
- **Search, comments and scheduling** are off on every collection. The site has no search, takes no
  comments, and has no timer to publish later.
- **Not checked on save** names a rule the admin cannot enforce. The template copes as the notes under each
  table say, or Don keeps to it.

## Posts (`posts`)

Long-form writing at `/writing/<address>/`. Every post is an entry in the admin.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The post's heading, its place in listings and the browser tab. | A post needs one. | Required. At least one character. |
| `summary` | One or two sentences under the title in listings, in the feed and on the post's share card. Not the same as the description of a page (see "How similar fields differ"). | A post needs one. | Required. |
| `date` | The date shown on the post and the date posts are sorted by. It is not the day Don published, which EmDash keeps separately and does not show. | A post needs one. | Required. A calendar date and time picked in the admin. |
| `updated` | "Updated" date shown beside the date after a change. | No "updated" line. | Optional. Not checked on save: not before `date`. |
| `feature_image` | The large picture at the top of the post and on its card. | No picture. | Optional. Not checked on save: alt text required. |
| `featured` | Marks the post for the featured spot on the home page. | Not featured. | Yes or no. Starts as no. |
| `content` | The post's text. | An empty post. | Built-in blocks only. |

A post's topics are its Categories (`category`), not a field. Not checked on save: at least one topic, no topic
twice, at most one series, spelling check.

How the pages cope with the rules that are not checked on live posts:

- A post's topics come from its Categories only; its Tags are ignored. A Category with an entry in
  `src/config/topics.ts` takes that entry's name, colour, description and series flag. Any other Category
  is a free-form topic, shown with the site's neutral pill colour and the label saved in the admin. A
  Category whose address is `drift` or `convergence` is that series, and its old topic address
  forwards to the series page.
- A post with no Category shows no topic pill. The same Category twice is shown once. Two series on one
  post show one series marker, the first in the order of `src/config/topics.ts`. None of these fails a page.
- A feature picture with no alt text is drawn as decorative, so the page still passes the accessibility
  check. That is a safety net: each migrated picture carries its alt text, and Don adds
  it in the media library for a new picture.
- An "updated" date before the date is shown as written; the admin does not stop it.
- Body headings should start at level 2 and skip no level, because the title is the page's only level-1
  heading. The page does not change what Don writes.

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
is in `docs/writing.md`, "Writing and publishing a post".

## Pages (`pages`)

Pages with an address of their own: Home, About, Contact, Work with me, privacy pages. A page has no automatic address. Its `path` is its address. Every page is drawn on request by
one route, with the layout its `template` names, and is cached at the edge.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The page heading and the browser tab. | A page needs one. | Required. |
| `description` | One sentence for search results and the share card; no template draws it on the page. Still read as the fallback for the SEO panel's description until the values are moved into the panel. | A page needs one. | Required. |
| `path` | The page's whole address, for example `/about/` or `/privacy/tempo/`. The address EmDash makes from the title cannot hold a slash, so it is only the entry's name in the admin (for example `privacy-tempo`). | A page needs one. | Required. Unique. Lower-case words joined by hyphens, each ending in a slash. Refused when it starts with `writing`, `projects`, `interactive`, `api`, `files`, `404`, `500` or `pages`, which code routes own. |
| `template` | Which page layout draws it: `default`, `home`, `about` or `contact`. | `default`. | Required. One of the four. |
| `share_image` | The picture shown when the page is shared. Still read as the fallback for the SEO panel's image until the values are moved. | The site's default share picture. | Optional. Not checked on save: alt text required. |
| `feature_image` | A large picture at the top of the page. | No picture. | Optional. Not checked on save: alt text required. |
| `intro_photo` | The photo on the home page's introduction card. | The card leaves it out. | Optional. Not checked on save: alt text required. |
| `intro_name` | The name on the introduction card. | The card leaves it out. | Optional. Read only as the fallback until stage 3; the card then uses the page title. |
| `intro_tagline` | The line under the name. | Left out. | Optional. Read only as the fallback until stage 3; the wording moves to the bio (`intro_bio`). |
| `intro_bio` | The short paragraph on the card. | Left out. | Optional. |
| `intro_link_label` | The words on the card's first button. | The button is left out. | Optional. Read only as the fallback until stage 3; the buttons move to the `home-buttons` menu. |
| `intro_link_url` | Where the first button goes: an address on this site or an https address. | The button is left out. | Optional. Must start with one slash or with `https://`. Read only as the fallback until stage 3; the buttons move to the `home-buttons` menu. |
| `intro_second_link_label` | The words on the second button. | Left out. | Optional. Read only as the fallback until stage 3; the buttons move to the `home-buttons` menu. |
| `intro_second_link_url` | Where the second button goes. | Left out. | Optional. Same rule as the first button. Read only as the fallback until stage 3; the buttons move to the `home-buttons` menu. |
| `contact_note` | A note beside the contact form. | No note. | Optional. Read only as the fallback until stage 3; the note moves into the contact page's body (`content`). |
| `content` | The page text. | An empty page. | Built-in blocks only. |
| `content_after` | On the About page only: the text that follows the career timeline. | Nothing after the timeline. | Built-in blocks only. |

- Each template uses some fields and ignores the rest. `default` uses the title,
  feature picture and body. `home` also uses the intro fields and the `home-buttons` menu. `about` also uses `content_after`.
  `contact` draws the body (headings of level 3 or none; a body of only pictures counts as empty) and falls back to `contact_note` when the body is empty.
- The intro fields are all optional. Today the introduction is all or nothing, and that rule is
  not checked on save. The home page draws the card with whatever is filled in, and leaves out a button that has only one of its label and address.
- Menus replace the page settings that put a page in the header or footer. See "Menus".
- The home page must always be published. Nothing checks it. With no published page at `/`,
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
page draws what Don writes, so a level-1 heading in the body is drawn as one.

**Job title.** Don's job title appears only on the About page. Everywhere else, describe what he leads. No test
checks the pages any more, because they are in EmDash, so the care is Don's when he edits.

## Project stories (`projects`)

A project's four-part story at `/projects/<address>/`. The page is drawn on request
from the entry, like a post.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The project's name. | A project needs one. | Required. |
| `problem` | The one-line problem under the title and on the project's card. Shorter than a description (see "How similar fields differ"). | A project needs one. | Required. One sentence of at most 140 characters ending in `.`, `?` or `!`. A decimal such as 1.5 is fine; text such as "e.g. this" ahead of more words is refused. The rule is written in the field's label, so it shows before you save. |
| `description` | A short paragraph for search results and the share card. Still read as the fallback for the SEO panel's description until the values are moved into the panel. | A project needs one. | Required. |
| `project_status` | Where the project stands: shipped, experiment, in-progress or retired. Shown as a label on the card and page. | A project needs one. | Required. One of the four. |
| `date` | The date the project is sorted by and shown with. | A project needs one. | Required. |
| `list_image` | The picture on the project's card in the list. | A project needs one. | Required. Photos and PNG only, not SVG. |
| `list_image_description` | What a diagram shows, when the card picture is a diagram. | Left out. | Optional. Not checked on save: required when the card picture is a diagram. |
| `share_image` | The picture shown when the page is shared. Still read as the fallback for the SEO panel's image until the values are moved. | The site's default. | Optional. |
| `demo_url` | A live demo on drc.dev. | No demo link. | Optional. An https address on drc.dev or one of its subdomains. |
| `demo_title` | The words on the demo link. | A standard label. | Optional. |
| `stand_in_url` | A page that stands in for a demo that does not exist, such as a recording. | No link. | Optional. An https address. |
| `stand_in_label` | The words on that link. | A standard label. | Optional. |
| `source_url` | The public source code. | No link. | Optional. An https address. |
| `invitation` | The closing invitation. | The standard sentence. | Optional. |
| `replaced_by` | For a retired project: which project on the site replaced it. | No replacement shown. | Optional. One project only. Not checked on save: the project exists and is not itself. |
| `replaced_by_name` | The name of a replacement that is not on the site. | Left out. | Optional. |
| `replaced_by_url` | An https address for that replacement. | Left out. | Optional. An https address. |
| `diagram` | Where a diagram is uploaded. | No diagram. | Optional. SVG or PNG. This is the only field on the site that takes SVG. |
| `content` | The story: the four parts and the options table. | An empty story. | Built-in blocks only. |

- A project's themes are its Tags (`tag`). Not checked on save: one to four themes and spelling
  variants. The page shows each tag once, however many there are, and none when there are none.
- Not checked on save across fields, and how each is covered: demo or stand-in but not both, the demo
  link is drawn and the stand-in left out; a replacement only when retired, a replacement on an
  unretired project is ignored; a project or a name but not both, the picked project wins; a link
  only with a name, an address with no name is ignored; alt text on pictures, a picture with
  none is drawn as decorative; the shape of the story, which is four parts in order and one options
  table, accepted: nothing checks it, and the reusable section starts a story in the usual shape.
- The problem line keeps its stored rule (one sentence, at most 140 characters, ending in `.`, `?` or
  `!`). EmDash's refusal says only that the field does not match the format, so the rule is also written
  in the field's label.
- The reusable section `project-story` (in the seed, so a new database has it) holds the four level-2
  headings (Problem, Options, Build, Lessons) and an empty comparison table. Inserting it from the
  Sections library starts a new story. Nothing keeps a story to that shape.
- A retired project names its replacement with the Replaced by picker (`replaced_by`) or, for one that is
  not on the site, with `replaced_by_name` and an optional https `replaced_by_url`. A replacement the page
  cannot find is left out of the note.
- Pictures for the story go in the body, from the media library. There is no field per picture.
- To use a diagram, upload it through `diagram`. The media library then holds it and the body can
  place it. The library refuses SVG anywhere else.
- The old file settings became these fields: `status` is `project_status` (EmDash reserves `status`),
  `visual` is `list_image`, `image` is `share_image`, `themes` are Tags, and `visuals` has no field,
  because pictures sit in the body and diagrams are uploaded through `diagram`. `draft` is EmDash's draft
  state. The remaining keys kept their names, in snake case where they have two words.

## Career steps (`career_steps`)

One role on the career timeline on the About page. Drawn on request. Not a page of its own.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `role` | The job title for this step. | A step needs one. | Required. At most 120 characters. |
| `organization` | The employer or organization. | A step needs one. | Required. At most 120 characters. |
| `start` | The month the step began, such as `2021-03`. Text, because it names a month and not a day. | A step needs one. | Required. Year, hyphen, month. |
| `end` | The month it ended, or `present`. | A step needs one. | Required. Same shape, or `present`. Not checked on save: not before `start`. |
| `scope` | What the role covered. Shown under the role. Different from `decision` and `changed` (see "How similar fields differ"). | A step needs one. | Required. At most 300 characters. |
| `decision` | A decision made in the role. | Left out. | Optional. At most 300 characters. |
| `changed` | What changed because of it. | Left out. | Optional. At most 300 characters. |
| `wish` | What Don wishes he had known. | Left out. | Optional. At most 300 characters. |
| `next_move` | Why he moved on. | Left out. | Optional. At most 300 characters. Not checked on save: only the current role has no next move. |
| `achievements` | A list of short items. | No list. | Each item needs text. Not checked on save: 200 characters each. |
| `leadership` | A list of short items about leading. | No list. | Each item needs text. Not checked on save: 200 characters each. |
| `awards` | A list of awards, each with a name, a year and an optional link. | No list. | Name and year required. Not checked on save: name at most 200 characters; link is https only. |
| `related_posts` | Posts that relate to this step. | No links. | Any number of posts. Not checked on save: no post twice, no draft post. |
| `volunteer` | Marks a volunteer step so the timeline filter can show it. | A paid step. | Yes or no. Starts as no. |

- There is no position field. Steps are ordered as today: newest `start` first, and the newest is
  the current role, and its next move is left out. Not checked on save: only one current role.
- The timeline draws what is saved, so a date or a list item that breaks a rule above is shown as written.
  An award link that starts `http://` is shown without a link. A post named twice, or not published, is
  left out.

## Reading paths (`reading_paths`)

A "start here" path on the home page. Drawn on request.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `title` | The path's name. | A path needs one. | Required. |
| `description` | One sentence under the name. A path's description, not a page's (see "How similar fields differ"). | A path needs one. | Required. One sentence of at most 160 characters, ending in a full stop. |
| `position` | Where the path sits among the paths, from 1 to 4. | A path needs one. | Required. A whole number from 1 to 4. Not checked on save: two paths at one position, more than four paths. |
| `items` | The posts and projects on the path, in reading order. Each is a kind (post or project) and that entry's address. | A path needs one to five items. | One to five items, each with both parts. Not checked on save: the entry exists; no entry twice. |

- Items are a kind and an address, not a picker, because a path mixes posts and projects in an order
  that matters, and a reference field points at one collection only. The cost: the editor types the
  address. An entry whose address was changed is still found through its earlier address (the way the
  post and project pages follow a rename). The home page drops an item it cannot find and an item named twice, and shows at most four paths, by position.

## Now (`now`)

The Now section on the home page. Drawn on request. EmDash cannot limit a collection to one entry,
so the template shows the newest published one, draws no section when there is none, and copes with several.

| Field | Purpose and where it shows | Empty | Rule |
|---|---|---|---|
| `updated` | The date shown as "Updated". | An entry needs one. | Required. Not checked on save: not in the future. The date shown is the one saved. |
| `working_on` | One line: what Don is working on. | An entry needs one. | Required. One line of at most 200 characters. |
| `reading` | One line: what he is reading. | An entry needs one. | Required. One line of at most 200 characters. |
| `mba_research` | One line: his MBA research. | An entry needs one. | Required. One line of at most 200 characters. |
| `ai_experiments` | One line: the AI experiment he is running. | An entry needs one. | Required. One line of at most 200 characters. |
| `open_to` | The sentence about what he is open to. Today this is the body. | An entry needs one. | Required. |
| `open_to_link_label` | The words that link to the contact page. The template makes the link itself, so it cannot break. | An entry needs one. | Required. |

- Today's rule that the body is one paragraph is replaced by two fields.

## Taxonomies

Lists of terms an editor picks from. These are EmDash's own Categories and Tags, which it creates on
every database. The seed keeps their built-in names, labels and shapes: Categories can have parent
terms and Tags cannot. It changes one thing: each is attached to projects as well as posts. They
start with no terms, so they are added in the admin.

| Name | Used by | What it is |
|---|---|---|
| `category` | posts, projects | Categories. A post's topics go here. Each term's address is the topic's address. Colour, description and series flag stay in `src/config/topics.ts`. |
| `tag` | posts, projects | Tags. A project's themes go here. One term per theme, with one spelling and one address. |

- Both lists are on both collections, so the CMS does not stop a post having a tag or a project
  having a category. Today a post has no themes and a project has no topics. The post pages read categories only, and the project
  pages read tags only, so a stray term shows nowhere.
- There is no custom taxonomy. Don chose the built-in lists on 2026-12-02 to keep the model close to
  stock.

## Menus

Menus start with no links in the seed. The site draws its header and footer from them.

| Name | What it is |
|---|---|
| `header` | The links in the site header. |
| `footer` | The links in the site footer. |
| `home-buttons` | The home card's buttons; only the first two usable links show; a link must start with one slash or `https://`; read only by the home template. |

Order is the menu's own drag order. Two links cannot clash on a position.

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
| The self-assessment | Its own page, a code route. The Wayfinder post links to it in plain prose. The post's From and To lines and Practical Application paragraphs are written twice, once in the post and once in the assessment data, and nothing checks that they agree. |

The four answers that settled this:

- A project story is one plain body, with a short form for the settings.
- Project diagrams live in the media library.
- The self-assessment has its own page.
- No earlier renderer is kept except the table: EmDash draws code, images and headings, and the site's `BlockTable` draws tables.

## What stays in code

- The self-assessment definition: `src/data/assessments/wayfinder.ts`. Its statement-set version is unchanged, so a result link made earlier still opens.
- Topic colours, descriptions and series flags (`src/config/topics.ts`), and the series images.
- Blog settings (`src/config/`).
- The title of the writing and projects landing pages. The code routes own their headings. The menu
  label comes from the menu link.

When a template change needs new content, publish the content first and the code second. Code and content change
separately, and restoring the database to a point in time rewinds all content, not one entry.
