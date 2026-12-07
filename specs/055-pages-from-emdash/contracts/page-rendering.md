# Contract: page templates and the shell

Row ids go in test titles. Templates read `PageView` (`data-model.md` section 3). Every row is proven on the
seeded server with a cookie-less request unless its layer says otherwise.

## All templates

| Id | Rule |
|---|---|
| T1 | one `h1`, the page title, first in `<main>`; a body `h1` is drawn as written after it (rule 32) |
| T2 | canonical `https://www.doncoleman.ca<path>`, no query string; a preview's canonical is the page's `path` |
| T3 | `<title>`, description and sharing tags as today; the share image as a 1200 px JPEG; the site default when unset |
| T4 | strict CSP (hashes, no `'unsafe-inline'`), the header contract, readable with JavaScript off |
| T5 | pictures drawn with stored width and height; body pictures at EmDash's widths with `sizes` naming the page column, lazy; feature picture and intro photo at today's widths, eager; no alt text means `alt=""` |
| T6 | a missing media record leaves the picture out and draws the rest |
| T7 | a preview shows the draft notice; a published page does not |
| T8 | one `h1` first in `<main>`, `lang="en"`, the skip link first, landmarks banner (with `nav` "Main"), main and contentinfo; current marking with `aria-current` (spec FR-007a) |
| T9 | a body holds only the block types in spec FR-007b; no `style` attribute, inline script or inline event handler reaches the page from a body |

## Templates

| Id | Template | Draws, in order |
|---|---|---|
| T10 | `default` | title, description, feature picture, `content` (EmDash's `<PortableText>` through `EntryBody.astro`) |
| T11 | `home` | intro card (photo, name, tagline, bio, 0 to 2 buttons, each only with label and address), then `content` only when it holds text, then Now, Start here, Recent writing |
| T12 | `about` | title, feature picture, `content`, career timeline, `content_after` (nothing when empty) |
| T13 | `contact` | title, `contact_note` paragraphs, each an escaped `<p>` (none when empty), the unchanged `ContactForm`, the contact form, the privacy sentence and link owned by the template, laid out as today |
| T14 | unknown `template` value | `default` |
| T15 | two pages with one template | both draw it; two contact pages both submit |

## The shell

| Id | Rule |
|---|---|
| S1 | `SiteHeader` and `SiteFooter` markup unchanged; they take `MenuLink[]` |
| S2 | the header, footer, open-menu, not-found, home, career-timeline, contact-form, built-in-blocks and assessment baselines are byte-identical (research R14); `sections-*` is deleted |
