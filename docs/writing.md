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
- **Description.** Leave it empty and the site uses a post's `summary`, a page's `description` field, or a
  project's `description` field and then its `problem`, then the site default. The old `description` field on
  pages and projects still works until the values are moved into the panel; after that it will be removed.
- **Image.** Sized to a 1200 px JPEG. If it cannot be used, the site uses the old `share_image` field (pages and projects) or the feature picture (posts), and then
  the site default.
- **Canonical.** Type a path such as `/about/`, not the bare site address. If it names a different address,
  the entry leaves the sitemap.
- **Noindex.** Tells search engines to leave the entry out and takes it out of the sitemap. It stays in
  listings, the feed and topic pages. It can never turn off the site's own noindex for drafts and previews.

Panel values go live as soon as you save, even on a draft of a published entry (see "Drafts").

## After you publish

Publishing purges the cached pages that show the entry, and the change shows on the next request, or within 6
minutes for a picture's alt text or caption. Which tags each kind of entry purges is in "After a publish" in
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
Unpublishing does the same. Picture captions and alt text edited in the media library show within 6
minutes.

**Where the migrated posts came from.** The four real posts were moved in slice 8 by a one-off script,
removed in slice 12; its record is in git history. Posts were under an edit freeze from the production move
until the address comparison passed. The freeze is over.

**Getting through Cloudflare Access.** A tool that calls the admin from a terminal needs the headers of a
sign-in with `cloudflared`. The preview and production sign-ins are separate: a sign-in for one does not open
the other. A request sent without the headers its site needs fails at the sign-in page and changes nothing. The commands are written out in full under "Editing Now, a reading path or a career
step".

## Writing and publishing a project story

Project stories are entries in the EmDash admin, like posts: no pull request, no build and no agent in the
path. Don writes, previews and publishes a story himself, and it is live within a minute of publishing
(see "After a publish" in `docs/operations.md`). `docs/content-model.md`, "Project stories", says what each field is for.

**Write.** In the admin, add an entry to Projects and fill in the form: the title, the Problem line (its
label states the rule: one sentence, at most 140 characters, ending in a full stop, question mark or
exclamation mark), the description, the status, the date, the themes (they are Tags), the links, the
list picture and its description, and the invitation. The body is the story. Insert the reusable section
**Project story** from the Sections library (the section button in the editor): it gives the four parts
and an empty comparison table to fill in. Then write.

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

**A retired project.** Set the status to retired, then name what replaced it in one of two ways. Pick a
project on the site in the form's Replaced by picker: the note links to that story once it is published. If
the picked project is a draft, missing or the story itself, the note names no replacement at all, and the
name field is not used in its place. Or, for a replacement that is not on the site, type the replacement name
(Replaced by (name)), with an https address if it has one; without an address the name is shown unlinked.
If both are set, the picked project wins. The note reads "Retired. I no longer use or maintain this project.
It was replaced by ..." and, with no replacement, is the first sentence alone. A replacement is ignored
unless the status is retired.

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

**Write.** In the admin, add an entry to Pages. Set the title, the description (still a required
field until it is removed; see "The SEO panel"), the path (the address, in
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

**Removing the old home and contact fields (stage 3, Don only).** Stage 2 is done: the Home buttons menu and the contact page body hold the content, and nothing reads the seven old `pages` fields any more. These are the fields: "Introduction name" (`intro_name`), "Introduction tagline" (`intro_tagline`), "Introduction link label" (`intro_link_label`), "Introduction link address" (`intro_link_url`), "Introduction second link label" (`intro_second_link_label`), "Introduction second link address" (`intro_second_link_url`) and "Contact note" (`contact_note`). No agent does these steps. Empty nothing by hand first: the two address fields cannot be emptied, because their save rule rejects an empty value. That does not matter, because nothing reads them, and `remove-field` drops their columns with the leftover values (`/contact/` and `/writing/`), though old revisions keep them in the `revisions` table (harmless). Each `remove-field` run cannot be undone except by a restore, so take the backup or undo point before it. Run everything from the repository root in your own shell, with your tokens exported there. The first command, every time, uses the `.nvmrc` Node:

```sh
source ~/.nvm/nvm.sh && nvm use
```

1. Make the preview content database hold stage 2. If it does not (the Home buttons menu or the Contact body is missing there), use one of two ways. The home title and the other old fields need nothing on the preview.
   - Way A (recommended; two edits, wipes nothing): in the preview admin, `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev/_emdash/admin`, (a) in Menus create the menu with name `home-buttons` and label "Home buttons" holding "See how I can help" (the Contact page) and "Read my writing" (`/writing/`); (b) on the Contact page put the note's words in "Body" (`content`) and publish.
   - Way B (full refresh from production): this empties the shared preview database for every open preview until the pull finishes. Run the command, type `dcc-web-content-preview` when it asks, and note the Time Travel bookmark it prints. Then do the three steps it prints, in order: open `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev/_emdash/admin` so EmDash recreates its tables, and finish setup; sign in, create an Admin token on the preview and export it as `EMDASH_PREVIEW_TOKEN` (`EMDASH_TOKEN` stays production's); then run the pull command the script prints, `pnpm content:pull --to preview --preview-url https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev --package <the file it names>`.
     ```sh
     pnpm content:pull --to preview --reset --preview-url https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev
     ```

   After either way, open `/` and `/contact/` on the branch preview, `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`. The two checks: the home card shows its two buttons, and `/contact/` shows the contact note, both drawn by the new code.
2. Record the preview undo point (it prints a Time Travel bookmark), then remove the seven fields from `pages` on the preview.
   ```sh
   pnpm exec wrangler d1 time-travel info dcc-web-content-preview --env-file /dev/null
   node scripts/operations/model-change.ts remove-field --to preview --preview-url https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev pages intro_name intro_tagline intro_link_label intro_link_url intro_second_link_label intro_second_link_url contact_note
   ```
3. Open `/` and `/contact/` on the branch preview again. Nothing should change.
4. Approve the pull request. When it has merged and production has deployed, open `https://www.doncoleman.ca/` and `/contact/`. They look as they do today.
5. Back up production, then remove the seven fields on production (type `dcc-web-content` at the prompt), then open `/` and `/contact/` again. Nothing should change.
   ```sh
   bash scripts/operations/backup-content.sh
   node scripts/operations/model-change.ts remove-field --to production pages intro_name intro_tagline intro_link_label intro_link_url intro_second_link_label intro_second_link_url contact_note
   ```
6. Take a second backup, then rebuild the baseline from it (the backup prints its directory, a UTC stamp). It should show no change to `seed/seed.json` or `emdash-env.d.ts`. A difference is model drift and goes into a follow-up issue.
   ```sh
   bash scripts/operations/backup-content.sh
   node scripts/operations/model-change.ts baseline ~/Backups/dcc-web/<the UTC stamp the backup printed>
   ```

After a partial run (a command that stopped part-way), run it again with only the fields left; the log in `.cache/operations/` names them.

**Where the migrated pages came from.** The eight pages and the two menus were moved in slice 9 by a
one-off script, removed in slice 12; its record is in git history. The `path` rule that script changed is
now part of the stored model.

**Going back.** A bad edit is undone in the admin, or by restoring production with Time Travel (see
"Restoring" in `docs/operations.md`). A restore is judged successful when the `pages` collection and both menus read back as they were.

## Editing Now, a reading path or a career step

These are entries in the EmDash admin, like posts, projects and pages: there is no file to
edit, no pull request, no build and no agent in the path. Don writes, previews and publishes each one
himself, and it is live within a minute of publishing (see "After a publish" in `docs/operations.md`). `docs/content-model.md`
says what each field is for. An agent can leave a draft; only Don publishes.

**Now.** In the admin, open Now. The home page shows the newest published entry, so to change Now, add a
new entry (or edit the published one) and publish it. Set `updated` (the date shown), the four one-line
fields (`working_on`, `reading`, `mba_research`, `ai_experiments`) and the "open to" line. The "open to"
line is two fields: `open_to` is the sentence and `open_to_link_label` is the words in it that link to the
contact page. The home page draws the line only when both hold text, so fill in both. The page makes the
link itself, so it cannot break.

**A reading path.** Open Reading paths. Each path has a title, a one-sentence description, a position from
1 to 4 and one to five items. An item is a kind (post or project) and that entry's address (its slug), typed
in reading order. A renamed post or project is followed through EmDash's redirect (at most three steps), as
`docs/content-model.md` says, and the home page leaves out an item it cannot find or that is not published,
so check the path after deleting or unpublishing a post or a project.

**A career step.** Open Career steps. Each step has a role, an organization, a start and end month
(`2021-03`, or `present` for the end), the scope, and optional lists of achievements, leadership items and
awards (an award link must be an https address). Related posts are picked from the posts. The timeline puts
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
- `updated` is not in the future.
- A step's end month is not before its start month.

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
