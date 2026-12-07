---
name: content
description: Make a content update — an edit to a career entry, reading path, Now or assessment file under src/content, or the schema or section component it needs — on a branch, check the change tier, run the cheap local checks and open a PR with auto-merge, CI as the gate. Use for copy, frontmatter, new or retired entries, images and small schema fields; not for a new visible design or layout (/tweak), a new feature (/deliver), maintenance with no visible change (/chore) or a bug (/squash).
argument-hint: "Content change description, or a GitHub issue reference (#42, 42, or issue URL)"
user-invocable: true
disable-model-invocation: false
---

# /content — content updates

You make the edit yourself, in this context. There is no spec, plan or tasks, and a pure content
edit adds no test: the schemas, the build-time checks and the content-derived tests already cover
it (`docs/testing.md` "Real content in tests"). CI is the gate.

**Input:** `$ARGUMENTS` is the change description or a GitHub issue reference. If empty, ask for
it. For an issue, run `gh issue view <n> --json number,title,body,labels`; the PR then closes it.

## When to use

Content is user-visible, so this is not `/chore`; it is lighter than `/tweak`. Stop and hand off
as soon as any of these is true, naming the reason:

- A new visible design or layout: new CSS, a new section component or a template change. Use `/tweak`.
- A new collection, route or page type, or anything `/tweak`'s triage gate would send to `/deliver`. Use `/deliver`.
- A defect (something renders wrong or breaks). Use `/squash`.

A new schema field, a new section component prop or a check in `src/lib` that the edit needs is
still `/content`; see "Code and schema changes".

## Collection guide

All paths are under `src/content/`; the loaders are in `src/content.config.ts`. One file-format
rule covers every collection: a file with a body is `.mdx`, and a file without one is `.yaml`. A
file with the other extension (`.md`, or `.yml`) fails the build with a message that names it and
says what to rename it to (`src/lib/content/file-format.ts`). Every schema is strict: an unknown or misspelled key fails the build.

| Collection | Files | ID | Rules and where they are enforced | Author doc |
|---|---|---|---|---|
| `pages` | None: since slice 9 pages and the two menus are EmDash entries, not files, and `src/content/pages/` and the landing files are gone | The page's `path`, set in the admin | Written, previewed and published in the admin by Don, who holds the only content token; an agent makes no page or menu edit (`docs/operations.md` "Writing and publishing a page", `docs/content-model.md` "Pages" and "Menus"). A change to the page templates is not content: use `/tweak` or `/deliver` | none |
| `posts` | None: since slice 8 posts are EmDash entries, not files, and `src/content/posts/` is gone | Address from the title, set in the admin | Written, previewed and published in the admin by Don, who holds the only content token; an agent makes no post edit (`docs/operations.md` "Writing and publishing a post", `docs/content-model.md` "Posts"). A change to the post templates or the topic settings is not content: use `/tweak` or `/deliver` | `VOICE.md` |
| `projects` | None: since slice 10 project stories are EmDash entries, not files, and the folder of project files is gone | Address from the title, set in the admin | Written, previewed and published in the admin by Don, who holds the only content token; an agent makes no project edit (`docs/operations.md` "Writing and publishing a project story", `docs/content-model.md` "Project stories"). A change to the project templates is not content: use `/tweak` or `/deliver` | none |
| `career` | `career/*.yaml` (`.yml` is rejected) | File name | `role`, `organization`, `start` and `end` as `YYYY-MM` (`end` may be `present`), `scope`; optional categories (leadership, awards, volunteer) and post references by plain address (posts are in EmDash, so nothing checks them at build and the timeline leaves out a post that is not published); the newest step is the current role: `end: present` and no `nextMove`. Rules, including the cross-file ones, `collections/career-rules.ts`. Rendered by `CareerTimeline` on About | none; the schema is the reference |
| `readingPaths` | `reading-paths/*.yaml` (`.yml` is rejected) | File name | `title`, one-sentence `description` ending in a full stop, `position` 1 to 4, 1 to 5 `items` each `post: <slug>` or `project: <slug>`; cross-file rules (missing, duplicate, the four-path limit) in `collections/reading-path-rules.ts`. Rendered by `StartHere` on the home page | none |
| `now` | `now/now.mdx` (`now.md` is rejected) | `now` | `updated` (a real day, not in the future), four one-line topics (`workingOn`, `reading`, `mbaResearch`, `aiExperiments`, up to 200 characters); the body is one paragraph linking to `/contact/`. Rules `collections/now-rules.ts`. Rendered by `Now` on the home page | none |
| `assessments` | `assessments/*.yaml` (`wayfinder.yaml`; `.yml` is rejected) | File name; the page at `/interactive/wayfinder/` draws it | Exactly five shifts of three statements, five scale labels (first "Rarely", last "Almost always"), unique `id`, and a `post` address of the form `/writing/<slug>/`. Rules `collections/assessment-rules.ts` | none; the schema is the reference |

Rules that are not in a schema: the job title appears only on the About page, so describe what
Don leads elsewhere (`tests/unit/content/job-title-only-on-about.test.ts`; the pages are in EmDash, so for them it is a convention in `docs/content-model.md` "Pages"). A site section
component name you are unsure of is in `src/components/sections/` (the widgets the page templates place beside a body).

## Images

The remaining collections hold no pictures: pictures for pages, posts and project stories are in EmDash's media library, with their alt text. The shared portrait is `src/assets/don-coleman.jpg`.

## Where the rules live

Each collection's schema, build-time checks and limits are in one module,
`src/content/collections/<name>-rules.ts`. When an edit fails or you need to know what is
allowed, read that module. Checks that several collections use are in `src/lib/content/`. The
reader (`src/lib/<x>.ts`, for example `now.ts`, `career.ts`, `reading-paths.ts`,
`assessment/lookup.ts`) loads and assembles the collection and holds no rule. Some checks run
from `generateId` in `src/content.config.ts`, and others when a reader or route calls them at
build time. Two test guards bind a content edit:

- Tests never name real content. They read `src/content/**` through `tests/helpers/content.ts`
  (`docs/testing.md` "Real content in tests"; guard `tests/unit/content/no-real-content-in-tests.test.ts`).
  So publishing, retiring or renaming an entry, or flipping `draft`, needs no test edit. Do not
  add one, and never re-date the fixture posts.
- Do not mention removed section components in guides (`tests/unit/site/docs-content-structure.test.ts`).

## Flow

1. **Preflight.** `git status` must be clean and you must be on `main` or in a worktree
   (`git remote get-url origin` must be a GitHub remote). Anything else: stop and tell the user.
2. **Branch** `content/<slug>` from `main` (a short kebab-case slug; no `specs/` or `.specify/`
   directory is made).
3. **Edit** using the guide above and the author doc for the collection. Keep to the voice
   rules in `VOICE.md` for prose. Commit with a conventional message (`docs(content): ...` for an edit, `feat(content): ...` for a new entry).
4. **Gate** (next section).
5. **PR.** Read `.claude/skills/_shared/open-pr.md` and follow it exactly. The body says what
   changed and where to see it on the preview, includes `Closes #<n>` for an issue, and lists
   any `[PREVIEW-CHECK]` items (`.claude/skills/_shared/preview-check.md`).
6. **After the merge,** clean up as `CLAUDE.md` "Merging" says.

## Gate

Read `.claude/skills/_shared/verify-gate.md`. It applies, with one difference. When the diff
changes no code (nothing outside `src/content/`, no file under `src/content/collections/`, and no
test), commit, run `git fetch origin` and
`node scripts/ci/changed-paths.ts --base origin/main` as that file says, then run, whatever tier
it prints:

```
pnpm run lint:secrets && pnpm run test:unit && pnpm run test:build:content
```

instead of the full `pnpm run verify`, which needs no go-ahead from Don here. `test:build:content`
builds the real site (`local-site` and `on-demand-routes`), so no separate `pnpm run build` is needed.
Follow the Local toolchain section of `CLAUDE.md` for the pnpm calls (node version, the guard for a test
or build run). Why this is enough: copy cannot move a visual baseline, because every shot is taken on the
fixture site, and the real menus are in EmDash, so no edit to a file under `src/content/` moves one.

## Code and schema changes

When the edit needs code outside `src/content/` (a section component, a reader or check in
`src/lib`) or a schema change:

1. Write the failing test first at the cheapest layer (`docs/testing.md` "Where a test goes"),
   and see it fail.
2. Make the change, then run `pnpm run verify:quick` under the guard.
3. That diff runs the full tier. `_shared/verify-gate.md` applies unchanged, including Don's
   go-ahead before the full `pnpm run verify`.

If the change turns into a new visible design or layout, stop and hand off to `/tweak`. If it
becomes a new feature, hand off to `/deliver`.
