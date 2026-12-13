# Writing

How to write, preview and publish on the site, in the EmDash admin. This is the one author guide: it covers
posts, project stories, pages, and Now, the reading paths and the career steps. For what each field is for, it
points to `docs/content-model.md` and does not repeat it. For what a publish purges and when a change shows, see
"After a publish" in `docs/operations.md`.

Everything here is written and published by Don in the admin. There is no file to edit, no pull request and no
build in the path. EmDash steps below come from its docs, cited where they appear
(https://docs.emdashcms.com/guides/working-with-content/, https://docs.emdashcms.com/guides/preview/,
https://docs.emdashcms.com/guides/media-library/, https://docs.emdashcms.com/guides/sections/ and
https://docs.emdashcms.com/guides/authentication/). Where a docs page does not say something, this guide says so
instead of guessing.

## What agents may do

What agents may do is in `CLAUDE.md`, "Content". EmDash's roles page does not say whether a Contributor can
edit published content, so this site treats a Contributor as able to draft new entries only.

## Previewing

Before publishing, open the signed preview link the admin gives for the draft (the admin's preview or "View on
site" button). It shows the entry as the site draws it, with a notice that it is a draft, and nothing is stored in
a cache. The link lasts 1 hour unless Don asks for longer (EmDash accepts one second to seven days). A link cannot
be withdrawn on its own and stays valid until it expires; changing EmDash's preview signing secret withdraws all of
them. The EmDash preview page does not say what happens to existing links when the secret changes, so that last
point is this repository's own finding. A draft's own address answers not-found to everyone else.

Previews on `workers.dev` and the shared preview admin are for testing only. The preview admin reads a copy of
production that Don refreshes when he chooses (see "Copying content between environments" in
`docs/operations.md`), so nothing written there reaches the public site, and a refresh wipes it. Write and
publish on production.

## What a body may contain

A body uses only EmDash's built-in blocks: headings, paragraphs, lists, quotations, tables, code blocks and
pictures with a caption. The site adds no block of its own. `docs/content-model.md`, "What a body may contain",
says why and lists what is and is not available. In short:

- Start headings at level 2, because the title is the page's only level-1 heading. A heading has no id, so a
  link to a heading opens the page at the top.
- A table is the built-in table, drawn by the site as a labelled scroll region that takes keyboard focus. A wide one scrolls inside it.
- A lead paragraph, a button or a side image is an ordinary paragraph, link or image.
- Inline HTML and footnotes are not available in the editor.
- The markup and default styles of code and pictures come from EmDash and can change in a minor release.

## Pictures and alt text

Upload a picture in the media library or through the media picker while editing. In a body, select the picture
after inserting it to set its alt text and caption. EmDash saves a caption with the use, so editing the library
item does not change other entries. EmDash's media page does not say whether alt text is required or what makes
good alt text. On this site, give every picture alt text; a picture saved without it is drawn as decorative, which
is a safety net and not a reason to leave it out. A photo goes with no caption unless it needs one. SVG is not
accepted by default, so a diagram is uploaded through the entry's `diagram` field (see "Writing and publishing a
project story"). Unused media stays in the bucket until Don removes it by hand.

## Code blocks

Use the built-in code block. It can carry a file name, which the site shows above the code. It has no syntax
highlighting and no copy button: the code is one colour of text. A caption that used to name a file is now the
file name.

## Drafts

The first save creates a draft. The editor autosaves, and saving a published entry updates only its draft, so
visitors keep the live version until Don chooses Publish changes. A slug change follows the same flow: a
published address that changes forwards to the new one, but a draft's does not. Unpublish removes the live
version and keeps the draft. EmDash lists the 20 newest revisions of an entry, and Restore copies one into a new
draft without publishing it.

Saving a draft of a published entry puts its SEO panel values and taxonomy terms live at once, and revisions do not
record them (EmDash issue emdash#4028, open). Treat a change to either on a published entry as a publish.

## The SEO panel

Every post, page and project has an SEO panel in the admin. The site reads it. Use it for the title and
description search engines show, the picture shown when the page is shared, a canonical address and noindex.
- **Title.** Changes the browser tab and the share title only. The site name stays on the end, and the
  heading on the page stays the entry's title.
- **Description.** Leave it empty and the site uses a post's `summary` or a project's `problem`, then the
  site default. A page has nothing of its own to fall back to, so an empty panel description on a page gives
  the site default. Pages and projects no longer have a `description` field.
- **Image.** Sized to a 1200 px JPEG. If it cannot be used, the site uses the feature picture (posts only),
  and then the site default. Pages and projects no longer have a `share_image` field.
- **Canonical.** Type a path such as `/about/`, not the bare site address. If it names a different address,
  the entry leaves the sitemap.
- **Noindex.** Tells search engines to leave the entry out and takes it out of the sitemap. It stays in
  listings, the feed and topic pages. It can never turn off the site's own noindex for drafts and previews.

Panel values go live as soon as you save, even on a draft of a published entry (see "Drafts").

## After you publish

Publishing purges the cached pages that show the entry, and the change shows on the next request, or, for a picture's alt text or
caption, on the first visit after the 5 minutes are up (that visit still gets the old copy) or after the next deploy. Which tags each kind of entry purges is in "After a publish" in
`docs/operations.md`. A bad edit is undone in the admin, or by restoring production (see "Restoring" there).

## Writing and publishing a post

Posts are entries in the EmDash admin, not files. There is no pull request, no build and no agent in the
path: Don writes, previews and publishes a post himself, and it is live within a minute of publishing
(see "After a publish" in `docs/operations.md`). `docs/content-model.md`, "Posts", says what each field is for.

**Write.** In the admin, add an entry to Posts. Fill in the title, the summary, the date, and the
Categories the post belongs to (they are its topics; a Category named `drift` or `convergence` makes it part
of that series). The address comes from the title, so check it before the first publish: a published
address that changes forwards to the new one, but a draft's does not. Do not use `all`, `drift`,
`convergence`, `topics` or `rss.xml` as an address. The site's listing, series, topic and feed pages
already live there, so the post would be unreachable and nothing warns on save. Add alt text to every
picture in the media library; a feature picture saved without it is drawn as decorative.

**What the body can hold.** Only EmDash's built-in blocks: headings, paragraphs, lists, quotations,
tables, code blocks and pictures with a caption. Start headings at level 2, because the title is the
page's only level-1 heading. A code block can carry a file name, which the site shows above it. A table
scrolls inside its own region.

**The Comparison section.** For a post that weighs options, insert **Comparison** from the Sections
library (the section button in the editor). It gives a lead paragraph, an empty table and a closing line on
why the chosen option won. Put it under a level-2 heading. Fill the table by the cell convention in
"Writing and publishing a project story" below. A section is copied into the entry on insert, so a later
edit to the section in the library does not change any entry that already has it.

**What the move to EmDash lost.** Three things: syntax highlighting and the copy button on code blocks,
and heading anchors (the link icon beside a heading). Don accepted this and will revisit custom behaviour later. Nothing in the four migrated posts links to a heading.

**Preview.** Before publishing, open the signed preview link the admin gives for the draft. It shows the
post as the site draws it, with a notice that it is a draft. The link lasts 1 hour unless Don asks for
longer (at most 7 days) and cannot be withdrawn one link at a time; changing EmDash's preview signing
secret withdraws all of them. A preview shows no questions panel and is never stored in a cache, and a
draft's own address answers not-found to everyone else.

**Publish on the preview too.** The preview crawl that gates every pull request follows links to
posts, and every preview reads the shared preview database. A post that a page in the repository links
to (a project story, the assessment page, a reading path) must be published there as well as on
production. The four migrated posts were published in the preview admin and stay published so later pull
requests' previews pass. See "Copying content between environments" in `docs/operations.md` for the reset and pull that brings production's posts to the preview.

**Publish.** Publishing purges the cached pages that show posts, so the post page, the listings, the
home page, About, the feed and the sitemap draw the change on the next request.
Unpublishing does the same. Picture captions and alt text edited in the media library show after the first visit once the 5 minutes are up (that visit still gets the old copy), or after the next deploy.

**Where the migrated posts came from.** The four real posts were moved in slice 8 by a one-off script,
removed in slice 12; its record is in git history. Posts were under an edit freeze from the production move
until the address comparison passed. The freeze is over.

**Getting through Cloudflare Access.** A tool that calls the admin from a terminal needs the headers of a
sign-in with `cloudflared`. The preview and production sign-ins are separate: a sign-in for one does not open
the other. A request sent without the headers its site needs fails at the sign-in page and changes nothing. The commands are written out in full under "Editing Now, a reading path or a career
step".

## Editing a topic's name and description

A topic is a Category term, and the term is the only place its wording lives. Its name is the term's label
exactly as stored, and its description is the term's description exactly as stored. The site shows them on
the pills, the topic and series pages, the series banner, the series marker and the "More in" link on a
post, the landing page's series cards and the home page's Recent writing links. A saved edit shows on a
cached page at once, with no deploy.

- **Edit a topic.** Open Categories in the admin, open the term, change Label or Description and save.
  Nothing is shown in a different form from the one you saved. A label of only spaces shows the term's
  address instead. A blank description is left out, and the topic page's search description reads "Posts on" and the name in lower case.
- **Add a topic.** Add a Category and give it a label and description. No code is needed. Every Category
  other than `drift` and `convergence` is a plain topic, drawn in mist. It joins the pill row on `/writing/`
  and the all-posts pages once it has a published post. The row lists plain topics by number of posts, most
  first, ties by label A to Z, and leaves out a Category with no published post. Its topic page and sitemap
  entry exist at once, and with no posts the page shows the empty message.
- **A topic exists only while its term does.** An address with no term gets no pill, series marker, card or
  link, its topic or series page shows the not-found page, and the sitemap leaves it out. Deleting a term
  removes the topic from the site.
- **Renaming or re-addressing a plain topic needs no code.** Changing a plain Category's address changes its
  page address (`/writing/topics/<address>/`), and nothing redirects the old address, so old links break
  unless a redirect is added in code.
- **Never change a series' address.** `drift` and `convergence` are the keys for the series settings in
  `src/config/topics.ts`, and changing one breaks the series page and loses those settings.
- **What still needs code.** A new series (its entry in `src/config/topics.ts` with its colour, its picture
  in `src/config/series-images.ts` and its place in the order), and a series' colour, picture and order.

- **The Recent writing intro on the home page.** It is a widget (see "Editing the footer note, the views note or the
  Recent writing intro"), so renaming or removing a series in the admin does not change it. Edit that widget's
  sentence too.

## Writing and publishing a project story

Project stories are entries in the EmDash admin, like posts: no pull request, no build and no agent in the
path. Don writes, previews and publishes a story himself, and it is live within a minute of publishing
(see "After a publish" in `docs/operations.md`). `docs/content-model.md`, "Project stories", says what each field is for.

**Write.** In the admin, add an entry to Projects and fill in the form: the title, the Problem line (its
label states the rule: one sentence, at most 140 characters, ending in a full stop, question mark or
exclamation mark), the status, the date, the themes (they are Tags), the links, the
list picture, and the invitation. The description for search results and share cards is the SEO panel's. The body is the story. Insert the reusable section
**Project story** from the Sections library (the section button in the editor): it gives the four parts
and an empty comparison table to fill in, so it already includes what the Comparison section would add.
Then write. The section is copied in, so editing it later does not touch a story.

**Writing conventions.** These are conventions, not checks: nothing stops a story that breaks them.
- Four parts at level 2, in this order: Problem, Options, Build, Lessons. The title is the page's only
  level-1 heading.
- In Options, a short paragraph, the comparison table, then a line saying why the chosen option won. In
  the table, use the words Yes, Partly or No in each cell, and set the chosen option's name in bold.
- Every picture has alt text, set in the media library when it is uploaded. A photo goes straight after the
  heading of its part, with no caption.
- A diagram is an SVG uploaded through the entry's `diagram` field, then placed in the Build part with a
  caption that says in words what it shows. A new diagram carries its own fonts, or is a PNG instead,
  because an SVG drawn as a picture cannot use the page's fonts.

**A retired project.** Set the status to retired, then pick the project that replaced it in the form's
Replaced by picker: the note links to that story once it is published. If the picked project is a draft,
missing or the story itself, the note names no replacement at all. A replacement that is not on the site
cannot be named. The note reads "Retired. I no longer use or maintain this project.
It was replaced by ..." and, with no replacement, is the first sentence alone. A replacement is ignored
unless the status is retired.

**The list picture's alt text** is set on the picture itself, in the media library. A picture with none is
drawn as decorative; there is no separate description field.

**Preview.** Before publishing, open the signed preview link the admin gives for the draft. It shows the
story as the site draws it, with a notice that it is a draft. The link lasts 1 hour unless Don asks for
longer (at most 7 days). A draft's own address answers not-found to everyone else.

**Publish.** Publishing purges the `projects` tag and the entry's id, so the story, the Projects page,
its neighbours, the home page and the sitemap draw it on the next request. Unpublishing does the same.

**Publish on the preview too.** The preview crawl that gates every pull request follows links to
projects, and every preview reads the shared preview database. A project that a page in the repository
links to must be published there as well as on production. The six migrated stories were published in the
preview admin and stay published so later pull requests' previews pass.

**Where the migrated stories came from.** The six stories were moved in slice 10 by a one-off script,
removed in slice 12; its record is in git history. That script also changed the Problem field's label to
state the rule and created the `project-story` section, so both are now part of the stored model.

**Going back.** A bad edit is undone in the admin, or by restoring production with Time Travel (see
"Restoring" in `docs/operations.md`).

## Writing and publishing a page

Pages and the three menus (Header, Footer and Home buttons) are entries in the EmDash admin, like posts and project stories:
no pull request, no build and no agent in the path. Don writes, previews and publishes a page himself, and
it is live within a minute of publishing (see "After a publish" in `docs/operations.md`). `docs/content-model.md`, "Pages", says
what each field is for.

**Write.** In the admin, add an entry to Pages. Set the title, the path (the address, in
lower-case words with hyphens, starting and ending with a slash, for example `/about/`) and the template.
The path refuses the first words `writing`, `projects`, `interactive`, `api`, `files`, `404`, `500` and
`pages`, because code owns those addresses; the admin tells you when a path is refused.

**Choose the template, and the fields it reads.**
- Default: the title, the feature picture if set, and the body.
- Home: the intro card (photo and bio; the name is the page title; no tagline; then up to two buttons from the Home buttons menu only, each drawn only when its label and address are both set, and none when the menu has no usable link), then the body only when it has text, then Now, Start here and recent writing, which
  the template places itself.
- About: the feature picture, the body, the career timeline (placed by the template), then the second body
  field (`content_after`), which draws nothing when empty.
- Contact: the page body (headings of level 3 or none; a body of only pictures counts as empty), then the form and
  its privacy sentence, which the template owns. The body is the contact note; nothing is drawn when it has no text.

**Preview.** Before publishing, use the admin's preview button. It signs a link at `/pages/<id>/` that shows
the draft by its template with a notice that it is a draft and a no-index signal. The link lasts 1 hour
unless Don asks for longer. A draft's own address answers not-found to everyone else. The admin's "View
published" link for a page opens `/pages/<slug>`, which answers not-found; open the page at its own address.

**Publish.** Publishing purges the `pages` tag and the entry's id, so the page, the menus and the sitemap draw
it on the next request. Unpublishing does the same and the address answers not-found.

**Add a page to a menu.** Open Menus, choose Header, Footer or Home buttons and add an item: pick the page (a link to a
page follows the page's path if Don changes it) or type an address for a custom link. A link to a draft page
is left out until the page is published. Home buttons has no draft, shows only its first two usable links, and an address must start with one slash or `https://`. Saving the menu purges its tag, so every page shows it at once.

**Where the old home and contact fields went.** The seven old `pages` fields (`intro_name`, `intro_tagline`, `intro_link_label`, `intro_link_url`, `intro_second_link_label`, `intro_second_link_url` and `contact_note`) were removed from the preview and production databases on 2026-12-10 with `model-change.ts remove-field`. The procedure is in git history (#288).

**Where the migrated pages came from.** The eight pages and the two menus were moved in slice 9 by a
one-off script, removed in slice 12; its record is in git history. The `path` rule that script changed is
now part of the stored model.

**Going back.** A bad edit is undone in the admin, or by restoring production with Time Travel (see
"Restoring" in `docs/operations.md`). A restore is judged successful when the `pages` collection and both menus read back as they were.

## Changing the site name, tagline, social links or share image

These are settings in the EmDash admin, not entries. Make the change on the preview first, then on production.

1. **Name and tagline.** Open Settings, then General. Under Site Identity, edit **Site Title** (the site name) and
   **Tagline** (the default description for a page with none of its own), then click **Save Settings**.
2. **Social links.** Open Settings, then Social Links. Under Social Profiles, type a username in **GitHub** and in
   **LinkedIn** (for example `drcdev`); a leading `@` is dropped, and a full `https://` address also works. Leave
   the other networks empty; the site ignores them. Click **Save Settings**.
3. **Share image.** Open Media, click **Upload Files**, choose the picture (1200 by 630), open it and set **Alt text**,
   then save. Do this before the next step: the settings screen copies the alt text when you pick the picture. Then open
   Settings, then SEO, under Search Engine Optimization click **Select Image** beside **Default Social Image**, pick the
   picture and click **Save Settings**. Leave **Title Separator** empty; the site does not read it.

An empty field keeps the value from the code. A save shows on the next visit.

## Editing the footer note, the views note or the Recent writing intro

These three short notes are EmDash widgets. Make the change on the preview first, then on production. A widget has no
draft: **Save** is live on the next visit.

1. **Create the area (once).** Open Widgets in the admin and click **Add Widget Area**. Enter **Name** exactly
   `footer-note`, `views-note` or `recent-writing-intro`, then **Label** (for example "Footer note") and
   **Description** (one line saying where it draws), and click **Create**.
2. **Add the text.** In the area, drag **Content Block** in. Fill **Title** (for your own reference; it is never drawn)
   and **Content** (the note), then click **Save**.
3. **Change it later.** Open the area, edit **Content** and click **Save**.

What the site draws: the first Content Block in the area with text. Use normal paragraphs, with bold, italic and links.
A link must start with `https://`, `http://`, `mailto:` or a single `/`; any other address is drawn as plain text.
Headings, lists and images are left out. With no widget, or an empty one, nothing is drawn in that place (the
Recent writing heading stays). If a series is renamed or removed, edit the `recent-writing-intro` widget as well,
because its text is fixed.

Keep the footer note plain or bold: italic makes every page fetch the italic font file, which is not otherwise loaded
on most pages, and the footer text can move when it arrives.

## Editing Now, a reading path or a career step

These are entries in the EmDash admin, like posts, projects and pages: there is no file to
edit, no pull request, no build and no agent in the path. Don writes, previews and publishes each one
himself, and it is live within a minute of publishing (see "After a publish" in `docs/operations.md`). `docs/content-model.md`
says what each field is for. An agent can leave a draft; only Don publishes.

**Now.** In the admin, open Now. The home page shows the newest published entry, so to change Now, add a
new entry (or edit the published one) and publish it. Set the four one-line
fields (`working_on`, `reading`, `mba_research`, `ai_experiments`) and the "open to" line. The "open to"
line is two fields: `open_to` is the sentence and `open_to_link_label` is the words in it that link to the
contact page. The home page draws the line only when both hold text, so fill in both. The page makes the
link itself, so it cannot break. The date shown as "Updated" is when the entry last changed; there is no
field for it. Saving an unpublished draft of the entry also moves it.

**A reading path.** Open Reading paths. Each path has a title, a one-sentence description, a position from
1 to 4 and one to five items. An item is a kind (post or project) and that entry's address (its slug), typed
in reading order. A renamed post or project is followed through EmDash's redirect (at most three steps), as
`docs/content-model.md` says, and the home page leaves out an item it cannot find or that is not published,
so check the path after deleting or unpublishing a post or a project.

**A career step.** Open Career steps. Each step has a role, an organization, a start and end month
(`2021-03`, or `present` for the end), the scope, and optional lists of achievements, leadership items and
awards (an award link must be an https address). A step has no reflection fields. Related posts are picked from the posts. The timeline puts
the newest start first, and the newest is the current role.

**Preview, then publish.** Use the admin's preview button before publishing. A preview has its own
copy of the content, so a change made there does not reach the public site; publish on the preview first
when you want to see the page drawn, then make the same change on production. Publishing purges the
collection's tag (see "After a publish" in `docs/operations.md`).

**Conventions, not checks.** These rules used to fail the build when a file broke them. Nothing checks them
now; they are Don's to keep when he edits:
- Don's job title appears only on the About page, never in other copy; describe what he leads instead.
- There is one current role, the newest step, and it is the only step with no end month.
- There are at most four reading paths, at positions 1 to 4, and each item appears once.
- There is one Now entry that matters: the newest published one is shown, so unpublish the old one if you
  add another.
- A step's end month is not before its start month.

**Where the E3 fields went.** The twelve fields the site no longer reads (on `projects` `description`, `share_image`, `list_image_description`, `replaced_by_name` and `replaced_by_url`; on `pages` `description` and `share_image`; on `career_steps` `decision`, `changed`, `wish` and `next_move`; on `now` `updated`) were removed from the preview and production databases on 11 December 2026 with `model-change.ts remove-field`, and Don cleared the four old patterns on the Now one-line fields in both admins. The procedure is in git history (#290).

**Where the first entries came from.** The seven career steps, two reading paths and the Now entry were
moved in slice 11 by a one-off script, removed in slice 12; its record is in git history.

**Getting through Cloudflare Access.** Both sites sit behind Cloudflare Access, so a tool that calls the
admin from a terminal needs the headers of a sign-in with `cloudflared`. The branch alias is the one
placeholder: the pull request body names it.

```
cloudflared access login https://<alias>-dcc-web.drc-dev.workers.dev
export EMDASH_PREVIEW_HEADERS="cf-access-token: $(cloudflared access token -app=https://<alias>-dcc-web.drc-dev.workers.dev)"
cloudflared access login https://www.doncoleman.ca/_emdash/admin
export EMDASH_HEADERS="cf-access-token: $(cloudflared access token -app=https://www.doncoleman.ca/_emdash/admin)"
```

**The freeze.** Career steps, reading paths and Now were frozen from the production move until the address
comparison passed after the deploy. The freeze is over. An urgent Now edit, like any other change, is made in
the admin only.

**Going back.** A bad edit is undone in the admin, or by restoring production with Time Travel (see
"Restoring" in `docs/operations.md`). While reverted to a backup, Don does not edit or publish these entries.
