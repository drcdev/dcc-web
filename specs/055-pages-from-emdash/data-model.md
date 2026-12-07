# Data model: pages, menus and site chrome (slice 9)

The content model already holds the `pages` collection and the empty `header` and `footer` menus (slice 5;
`seed/seed.json`, `seed/fixtures.json`). This slice changes one field rule, fills the collection and the
menus, and defines the view shapes the templates read. Research items are `research.md` R-numbers.

## 1. Page (EmDash `pages` entry)

| Field | Type | Rule on save | Read by |
|---|---|---|---|
| `title` | string | required | every template (the page's one `h1`), `<title>`, sharing |
| `description` | text | required | `<meta name="description">`, sharing; the default template's lead line |
| `path` | string | required, unique, pattern below | the lookup (R4), menus (R2), sitemap (R3), canonical |
| `template` | select | required, default `default`; `default`, `home`, `about`, `contact` | the catch-all |
| `share_image` | image | none | sharing image (1200 px JPEG, FR-008) |
| `feature_image` | image | none | default and About templates |
| `intro_photo` | image | none | home template |
| `intro_name`, `intro_tagline` | string | none | home template |
| `intro_bio` | text | none | home template |
| `intro_link_label`, `intro_second_link_label` | string | none | home template |
| `intro_link_url`, `intro_second_link_url` | string | `^(\/(?![/\\])|https:\/\/)` | home template |
| `contact_note` | text | none | contact template (split on blank lines, each part an escaped `<p>`; markup shows as text) |
| `content` | portableText | none | every template (the home template draws it only when it has a block with text) |
| `content_after` | portableText | none | About template |

**`path` rule (FR-015, changed by this slice):**

```
^\/(?!(?:writing|projects|interactive|api|files|404|500|pages)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$
```

An address that fails the segment part of this pattern (upper case, a dot, an underscore, an empty segment)
can never be a page, so the catch-all answers it not-found without the page lookup (spec FR-006a).

Today's committed rule lacks `500` and `pages`; the two live databases may also lack `interactive`
(R8). The source of truth is `PAGE_RESERVED_SEGMENTS` and `PAGE_PATH` in `src/lib/content-model.ts`;
`seed/seed.json` and `seed/fixtures.json` hold the same string (seed tests). The reserved list is no longer
derived only from `src/pages` folders (`pages` is EmDash's preview address, R5); the seed test states the
list and checks every first segment of a route under `src/pages` is in it.

**States.** Draft (never served to a visitor; only through a signed preview link at `/pages/<id>/`),
published (served at `path`), trashed (gone). Today's `draft` and `visible` flags map: live on production
→ published by Don; Work with me (`draft: true`, `visible: false`) → draft.

**Template rules (lost rules 7, 8, 9, 32 for pages).**
- Home: the intro card draws each filled field and leaves out an empty one; a button is drawn only when
  both its label and address are set (rule 7). `/` unpublished answers not-found (rule 8, Editor).
- A picture with no alt text is drawn decorative (`alt=""`) (rule 9); a picture whose media record is gone
  is left out.
- A body that starts with a level-1 heading is drawn as written; the title stays the first `h1` (rule 32).
- About: nothing after the timeline when `content_after` is empty. Contact: no note when `contact_note` is
  empty; the form and the privacy sentence always draw.

## 2. Menu (EmDash `header` and `footer`)

| Item field | Values used |
|---|---|
| `type` | `page` (a page entry) or `custom` (an address) |
| `referenceCollection`, `referenceId` | `pages` and the entry's translation group, for `page` |
| `customUrl` | `/writing/`, `/projects/` or an outside `https://` link, for `custom` |
| `label` | the link text, as written (EmDash refuses an empty label) |
| `target`, `titleAttr`, `cssClasses` | ignored by the site: every menu link opens in the same tab with the same markup (spec FR-007a) |
| `sort_order` | the menu's order |

Real menus written by the migration (spec Assumptions): header Home (`/`), Writing (custom `/writing/`),
Projects (custom `/projects/`), About (`/about/`), Contact (`/contact/`); footer Privacy policy, Terms of use,
Technology (page links). Work with me is not added.

## 3. View shapes (site code)

```ts
// src/lib/cms/navigation.ts
interface MenuLink { label: string; href: string; external: boolean }
interface SiteNavigation { header: MenuLink[]; footer: MenuLink[] }
interface NavigationRead { navigation: SiteNavigation; cacheHint: { tags: string[] } }
// tags: "emdash:menu:header", "emdash:menu:footer", "pages"

// src/lib/cms/pages.ts
interface PageView {
  id: string; path: string; template: "default" | "home" | "about" | "contact";
  title: string; description: string;
  shareImage?: ImageValue; featureImage?: ImageValue;
  intro: { photo?: ImageValue; name?: string; tagline?: string; bio?: string;
           links: Array<{ label: string; href: string }> };   // 0 to 2, only complete pairs
  contactNote: string[];                                       // paragraphs, empty when unset
  content: PortableTextBlock[]; contentAfter: PortableTextBlock[];
  isPreview: boolean;
}
interface PageRead { page: PageView | null; cacheHint: CmsCacheHint }
```

`SiteHeader` and `SiteFooter` keep their markup and current-page marking (`src/lib/nav.ts` `isCurrent`,
`isInSection`); their prop changes from `NavigationItem[]` (with `kind`, `position`, `source`) to
`MenuLink[]`. `PageLayout` loses `draft` from files and takes `isPreview`.

**Mapping rules (unit-tested in `tests/unit/cms/navigation.test.ts`).**
- An item EmDash returns as `/pages/<slug>` (with or without a trailing slash) becomes the `path` of the
  published page with that slug; if no published page has it, the item is left out.
- Any other item keeps its address; an `https://` address is external.
- Order and labels are EmDash's. The menus are flat today; a child item, if one exists, is drawn flat
  after its parent (no real menu has one).
- A page path a code route owns (R8 list) or a redirect source (`src/config/redirects.ts`) is unreachable:
  such a page is left out of the sitemap (spec FR-016). A menu link to it is drawn as EmDash resolves it.

## 4. Redirect (site configuration)

`src/config/redirects.ts`: `Record<string, string | { status: 301; destination: string }>`, one entry per
source of today's `public/_redirects` with the slash pair collapsed (R9): 9 Ghost and section addresses,
`/contact-thank-you`, `/cookie-policy`, `/writing/topics/drift` and `/writing/topics/convergence`, and
`/projects/tempo/privacy`. The two splat sources (`/writing/topics/<series>/*`) are on-request routes
(`src/lib/topic-redirects.ts`, T060c), because Astro's redirects drop a rest parameter's trailing slash. A unit test reads `tests/fixtures/redirect-lines.ts`
(a test-data copy of today's `public/_redirects`, made before the file is deleted) and checks every source
line answers the same destination through the module, so the module cannot drift from today's file. The
production reference (FR-021) is captured later, from `origin/main`'s copy of the file.

## 5. Fixture seed additions (`seed/fixtures.json`)

| Entry | Purpose |
|---|---|
| Pages at `/`, `/about/`, `/contact/`, `/work-with-me/`, `/privacy-policy/`, `/terms-of-use/`, `/technology/` (published, neutral fixture text) | the menus' page links resolve; home, about and contact templates; keeps the shell baselines identical (R14) |
| Home `/` with every intro field and an empty body | today's home (visual `home-now-start-here`) |
| A second home-template page `/fixture-home-text/` with a body and partial intro fields (no tagline, one button with no address) | body-shown case and lost rule 7 |
| `contact-form` rewritten: template `contact`, `contact_note` with two paragraphs | the contact template (visual `contact-form`) |
| `built-in-blocks` page (default template) moved from the file fixture | the built-in blocks baseline |
| Nested page `/privacy/fixture-app/` | nested addresses |
| Draft page `/fixture-draft-page/` | 404 to visitors, preview link, left out of menus and sitemap |
| Page with a feature picture without alt text | decorative picture (rule 9) |
| Page whose body starts with an `h1` | rule 32 |
| About-template page `/fixture-about-short/` with an empty `content_after` | nothing after the timeline |
| Contact-template page `/fixture-contact-plain/` with no `contact_note` | no note; a second contact page (T15) |
| Page `/fixture-missing-picture/` whose feature picture names a media id not in the library | the picture is left out and the page draws (T6) |
| Header menu: Home, Work with me, Writing (custom), Projects (custom), About, Contact, then a link to the draft page | today's six-link shell; the seventh link is left out by EmDash, so the pixels do not change and a seeded request proves the draft link is absent |
| Footer menu: Privacy policy, Terms of use, Technology | today's footer |

An outside link and an empty menu are covered by unit tests of the mapping and a component test of the
header and footer (an empty list draws no list); they would change the shell's pixels if seeded.

`sections` (the page of deleted components) is removed from the seed. Menus in `seed/seed.json` stay empty
(the live databases get theirs from the migration).
