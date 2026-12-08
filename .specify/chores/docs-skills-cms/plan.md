# Chore plan: docs-skills-cms (issue #226)

Branch `chore/docs-skills-cms`. Slice 13 of `docs/emdash-roadmap.md` ("Slice 13: documentation, skills and
issues", "Documentation overhaul"). The PR says `Closes #226` only; #122 stays open (Don's answer, see W9).
Compare against `origin/main`; the local `main` ref is stale in this worktree.

## Goal

Bring the documentation, the pipeline skills and the open content issues into line with the CMS
([issue #226](https://github.com/drcdev/dcc-web/issues/226)). Write one author guide, `docs/writing.md`, from
the how-to sections that now sit at the end of `docs/operations.md` (the three old author docs were deleted in
earlier slices, so this is a new file, not a replacement). Move the roadmap's lasting content (the decisions
still in force, the lost functions, the risks, going back, and one testing rule) into `docs/operations.md`,
`docs/content-model.md` and `docs/testing.md`, then delete `docs/emdash-roadmap.md` and every pointer to it.
Delete the closed design comparisons in `docs/design/`. Bring `docs/setup.md`, `docs/design-source.md`, the
setup walkthrough, the four pipeline skills, `_shared/` and `CLAUDE.md` up to date; retire the `/content`
skill. Write down Don's decision on agent access to the CMS: no agent account or token yet. Leave #122 open
with a comment listing the admin steps still to do, and re-scope #160, #161, #164, #168, #170, #171, #178 and
#189 against the CMS by rewriting their bodies. No user-visible behaviour changes: every file edited is
documentation, a skill, a code comment or a GitHub issue.

## Facts checked for this plan

- Slice 3 (#216, retire the `dcc-web-preview` Worker) is **still open**. So the `dcc-web-preview` *Worker*
  stays in `docs/setup.md` and the setup walkthrough as current fact, named with #216. The `dcc-web-preview`
  *D1 database* (preview questions cache) stays after #216 too, because D1 has no rename.
- The constitution (5.0.1) already holds the review rule of decision 4: Principle III says only Don publishes,
  an agent may create a draft, and an agent MUST NOT publish, change a published entry, or hold an account or
  token whose role allows either. Principle VII already allows a machine account for agents. So the decision
  below needs no constitution amendment.
- `src/lib/emdash-options.ts` sets `mcp: false`.
- `tests/unit/content-model/description.test.ts` reads `docs/content-model.md`: it needs exactly one
  `## From files` section (table keys as now), one `## Lost rules` section with 35 numbered rows whose fifth
  cell (the "Covered by" column) starts with Editor, Template, Replaced, Relation or Accepted, the collection
  headings `## … (\`slug\`)`, and some slice wording (for example "Filled in slice 10", `project-story`). Column
  order of the Lost rules table must not change; a header may be renamed.
- `docs/setup.md` is read by the setup-check tests (`tests/unit/setup-check/**`, `tests/unit/site-check/preview.test.ts`
  expects `docs/setup.md#pipeline-secrets`), and `scripts/setup-check/items.ts` names anchors. Keep every
  `## N. Title {#anchor}` heading and the one-section-per-item shape.
- Code comments cite the roadmap: `src/components/portable-text/BlockTable.astro:6`, `src/lib/site-origin.ts:2`,
  `scripts/content-pull.ts:5` ("roadmap decision 14"), and the roadmap rule "Built-in blocks are tested as a reader
  sees them" in `tests/component/portable-text/BlockTable.test.ts:1`, `tests/e2e/a11y.spec.ts:380`,
  `tests/e2e/built-in-blocks.spec.ts:1`, `tests/e2e/visual.spec.ts:312`. Six source comments cite
  `docs/design/blog.md` or `docs/design/portfolio.md`: `src/components/post/FeaturedGrid.astro`,
  `src/components/post/LeadStory.astro`, `src/components/post/TopicBanner.astro`, `src/layouts/PostLayout.astro`,
  `src/layouts/ProjectLayout.astro`, `src/pages/writing/index.astro`.
- CI tier (`scripts/ci/changed-paths.ts`): `docs/*.md` and non-code files under `.claude/skills/` are docs tier;
  `CLAUDE.md` and `.specify/` are skip-safe; any `.ts`/`.astro` file, and any non-`.md` file under `docs/` (the
  `docs/design/` images), makes the run **full**. W6 and W7 therefore make this PR full tier (see Risks).
- The home page's "See how I can help" button is content in the CMS (no match in `src/` or `seed/`), and the
  launch setup checks #122 mentions were retired (chore `retire-launch-checks`). Everything left in #122 is an
  admin action by Don.

## Don's answers (2026-12-08)

1. **Agent access to the CMS (decisions 4 and 14): (a).** No agent account or token yet. The docs
   (`CLAUDE.md`, `docs/writing.md`, `docs/operations.md`, setup item 24) say that agents have no CMS account,
   never sign in to the admin and never publish; an agent drafts text in the conversation or a scratch file and
   Don puts it into the admin. They also say what a later account would be: a Contributor machine account, which
   can draft new entries only (it cannot publish or edit a published entry, so edits to live entries stay Don's),
   with the MCP endpoint still off. W9 opens a plain follow-up issue for it. No setup item, setup-check item or
   configuration change is made.
2. **`docs/design/*`: delete.** W7 deletes the folder and rewrites the six code comments that cite it.
3. **Content issues: rewrite each body** to the CMS wording, plain and declarative (one short plain-language
   description; no decision lists, file paths, field names or test inventories), plus a one-line comment that
   it changed.
4. **#122 stays open.** W9 comments the admin steps still to do (publish the page; point the home page's button
   at it). The PR does not close #122.

## Acceptance

Run from the worktree root. Before-counts were taken on this branch at 26d9c69d.

1. **No roadmap left.** `test ! -e docs/emdash-roadmap.md`, and
   `git grep -n "emdash-roadmap" -- . ':!specs' ':!.specify/chores'` prints only
   `.specify/memory/constitution.md:7` (the dated Sync Impact Report, left deliberately; see "Decisions made").
   Before: 7 files outside the roadmap (`.claude/skills/content/SKILL.md`, `.specify/memory/constitution.md`,
   `CLAUDE.md` ×2, `docs/content-model.md`, `docs/operations.md`, `src/components/portable-text/BlockTable.astro`,
   `src/lib/site-origin.ts`).
2. **No pointer to the roadmap by another name.**
   `git grep -nE "roadmap (decision|item)|roadmap, \"|roadmap \"" -- docs CLAUDE.md .claude/skills src scripts tests`
   prints nothing. Before: `docs/operations.md` 2, `scripts/content-pull.ts` 1, four test files 1 each.
   (The `Lost rules` column header "Roadmap item" is renamed; see W1.)
3. **No design comparisons left.** `test ! -e docs/design`, and
   `git grep -n "docs/design/" -- . ':!specs' ':!.specify/chores' ':!tests/unit/ci/changed-paths.test.ts'`
   prints nothing. Before: 62 files under `docs/design/`, and 6 source comments plus the roadmap citing it.
   (`changed-paths.test.ts` uses `docs/design/…` only as sample path strings.)
4. **`/content` retired.** `test ! -e .claude/skills/content`, and
   `git grep -nE "(^|[^a-zA-Z_/-])/content([^a-zA-Z_/-]|$)" -- CLAUDE.md .claude docs` prints nothing.
   Before: 8 files (`_shared/{open-pr,preview-check,verify-gate,visual-baselines}.md`, `chore/SKILL.md`,
   `content/SKILL.md`, `tweak/SKILL.md`, `CLAUDE.md`), plus the roadmap.
5. **Slice 13 is not described as future.** `git grep -n "slice 13" -- docs CLAUDE.md .claude/skills` prints
   nothing. Before: `CLAUDE.md` 2, `content/SKILL.md` 1.
6. **One writing guide.** `test -f docs/writing.md`, and
   `grep -cE "^## (Writing and publishing|Editing Now)" docs/operations.md` prints `0` (before: `4`).
   `grep -c "docs/writing.md" docs/operations.md CLAUDE.md` is at least 1 in each.
7. **Stale skill and setup wording gone.** `grep -n "content collection schema" .claude/skills/*/SKILL.md`
   prints nothing (before: `tweak/SKILL.md:43`). `grep -n "serving static assets" docs/setup.md` prints nothing
   (before: line 156).
8. **Agent access written down as answer 1.** `CLAUDE.md`, `docs/writing.md`, `docs/operations.md` and
   `docs/setup.md` item 24 each say agents have no CMS account and never publish, and that a later account would
   be a Contributor's (`grep -n "Contributor" CLAUDE.md docs/writing.md docs/operations.md docs/setup.md` finds
   each). `git diff origin/main -- src/lib/emdash-options.ts scripts/setup-check` shows no change other than
   comments.
9. **Tests green.** Under the guard:
   `bash scripts/run-guarded.sh 600 pnpm exec vitest run tests/unit/content-model tests/unit/setup-check tests/unit/site-check tests/unit/ci tests/component/portable-text`
   is green, and the orchestrator's tiered gate is green. The tier is **full** because of W6 and W7; see Risks
   for how the gate is run.
10. **Issues.** #122 is open, with a comment listing the two admin steps. Each of #160, #161, #164, #168, #170,
    #171, #178 and #189 has the body written in W9 and a one-line comment that it changed. #216 has a comment
    that the roadmap is gone and its body is its whole spec. One new follow-up issue for a draft-only agent
    account exists. Check: `gh issue view <n> --comments` for each; every URL is listed under "Issue actions".

**Measured (W8).** Acceptance 1-8: 1 prints only `constitution.md:7`; 2, 3, 5, 7 print nothing; 4 and 6 pass
(`/content` gone, `0` old operations headings, `docs/writing.md` cited 1 in `CLAUDE.md`, 2 in operations);
8 finds Contributor in all four files and `src/lib/emdash-options.ts` and `scripts/setup-check` are unchanged
against `origin/main`. "Four pipelines" in `CLAUDE.md` and `chore/SKILL.md`; no "five". Nothing cites
`docs/posts.md`, `docs/pages.md` or `docs/projects.md` outside history.

## Scope

**In:** `docs/writing.md` (new), `docs/operations.md`, `docs/content-model.md`, `docs/testing.md` (one rule),
`docs/setup.md`, `docs/design-source.md` ("Content structure"), `docs/emdash-roadmap.md` (deleted),
`docs/design/` (deleted), `CLAUDE.md`, `.claude/skills/{chore,deliver,tweak,squash,setup-walkthrough}/SKILL.md`,
`.claude/skills/_shared/*.md`, `.claude/skills/content/` (deleted), the code comments listed above, and the
GitHub issues named above.

**Out:**
- `specs/` and `.specify/chores/`: history, left as they are.
- `VOICE.md`: no change (roadmap).
- The constitution: no edit (see "Decisions made").
- Slice 3 (#216): retiring the `dcc-web-preview` Worker and the docs lines that name it is #216's work.
- Any agent account, token, MCP endpoint or setup-check item (answer 1).
- Closing #122 (answer 4).
- Building any of the re-scoped features.
- Sharding the `e2e` job (slice 12 follow-up, its own chore).

**Follow-ups for the PR body:** #216 (retire `dcc-web-preview`, then drop its lines from `docs/setup.md`, the
walkthrough and `CLAUDE.md`); #122 (Don's two admin steps); the new draft-only agent account issue from W9; the
`e2e` sharding chore.

## Constitution Check

- I. Test-First: no behaviour changes; the existing doc-reading unit tests (content model, setup check, changed
  paths) stay green and are not weakened. No new test is needed for prose or comments. Pass.
- II. Automated Release Gate: the PR runs the tiered gate in CI (full tier); nothing bypasses it. Pass.
- III. Human Review: one PR from `drc-agents`, Don approves. The docs restate III's rule (only Don publishes; an
  agent may draft and never publishes or edits a published entry) and add that agents have no CMS account yet.
  Issue edits are outward actions done only as Don answered. Pass.
- IV. First-Party Before Custom: the writing guide describes EmDash's own admin features and built-in blocks,
  cited from the EmDash docs; nothing custom is added. Pass.
- V. Cached by Default: unchanged; `docs/operations.md` "After a publish" stays as the cache description. Pass.
- VI. Content in the CMS, Code in Git: the docs now say where content lives and who publishes it. Pass.
- VII. Private Data: no account is added. No secret is printed. Pass.
- VIII. Cloudflare Best Practices: no configuration change; setup docs keep the Cloudflare citations they have.
  Pass.
- IX. Cost Ceiling: no new resource or cost. Pass.
- X. Accessible, Fast and Private: no page changes. Pass.
- XI. Spec Kit Workflow: run as `/chore` (no user-visible behaviour change), plan in `.specify/chores/`. Pass.

## Decisions made (not forks)

- **The constitution's one mention of the roadmap stays.** It is in the dated Sync Impact Report (an HTML
  comment recording the 5.0.0 → 5.0.1 amendment), which is history, like `specs/`. Changing it would need the
  `speckit-constitution` skill and a version bump for no change in any rule.
- **Repoint the code comments that cite the roadmap** rather than leave dangling paths. They are comment-only
  edits with no behaviour change; they make the CI tier full (see Risks).
- **#216 is not re-scoped**, only told that its body is now its whole spec, because its body already is.
- **The roadmap's "Slice N status" and slice history are not moved.** They are history and stay in git; the
  pull requests and issues are named where a doc still needs them.
- **Slice wording held by tests stays** (for example "Filled in slice 10" in `docs/content-model.md`). It reads
  as dated history once the roadmap is gone, and changing it would mean editing the test, which this chore does
  not need.

## Work items

Final execution order: W1 → W9, one at a time. W1 and W2 move content before W6 deletes the roadmap; W6
deletes it and fixes every remaining reference in one sitting; W7 deletes the design docs; W8 sweeps; W9 acts on
GitHub. Each item reads `CLAUDE.md`, `VOICE.md` and the files it names; keeps the repository's plain style
(short declarative sentences, no marketing words); makes no behaviour change; and commits nothing (the
orchestrator commits).

### W1 Move the roadmap's lasting content into the operations, content-model and testing docs [x]

**Files:** `docs/emdash-roadmap.md` (read only), `docs/operations.md`, `docs/content-model.md`,
`docs/testing.md`, new `.specify/chores/docs-skills-cms/roadmap-mapping.md`.

Read the roadmap's "Decisions" (table, "Answers and review findings", "Decision 15"), "Slice 0 results",
"Functionality that may be lost" (all subsections), "Test simplification", "Risks", "Rollback" and "Sources and
confidence". Move what still governs the site, written as current fact (not as a plan or a decision record):

- `docs/operations.md`, new section "Why the site is set up this way" (after the intro): one short paragraph
  or row each for decision 2 (server-rendered, edge-cached, purge on publish; point to "After a publish"),
  4 and 14 (only Don publishes; agents have no CMS account yet, and a later one would be a Contributor machine
  account with MCP off: answer 1), 5 (no git mirror; backups cover recovery), 6 (stays on Workers Free, Workers
  Paid USD 5 is the fallback), 7 (Access on the admin and on every preview, CI crawl with a service token),
  8 (previews on `workers.dev`), 9 (one shared preview database, a copy of production refreshed by
  `content:pull` when Don chooses; the preview admin is a place to test, not to write), 10 (separate content
  database; the questions database is separate), 13 (`dcc-web-preview` kept until #216). Add "Known risks" (the
  roadmap's Risks rows that still apply: EmDash upgrade pace and built-in block markup, a built-in block failing
  CSP or accessibility, project stories drifting from the four-part shape, model drift between databases, a bad
  publish, a refused save on Workers Free, Worker Previews in beta) and "Going back" (there is no file content to
  return to: recovery is a restore from backup, and a code change is reverted by pull request). Replace the
  intro's "roadmap decision 14" and the "Production content is filling slice by slice…" paragraph with current
  fact.
- `docs/content-model.md`: a section "What a body may contain" (decision 15's rule and the "After" column of its
  component table, as current fact; the four follow-up answers); a section "Lost guarantees" holding the roadmap's
  "Functionality that may be lost" rows that still describe the site (Guarantees about content, Review/history and
  recovery, Writing features, Body content after decision 15), each with its current mitigation, numbered as the
  roadmap numbered "Guarantees about content" so the Lost rules column still resolves. Rename the Lost rules
  column header "Roadmap item" to "Guarantee" and the sentence that explains it, keeping the column order (the
  test reads the fifth cell). Replace "in the slices of `docs/emdash-roadmap.md`" in the intro. Do not touch
  `## From files`, the collection headings or any slice wording the test holds.
- `docs/testing.md`: the "Test simplification" rules not already there, in particular "Built-in blocks are
  tested as a reader sees them" as a bullet under an existing heading (the code comments repointed in W6 will
  cite `docs/testing.md` and this bullet's words).

Write `roadmap-mapping.md`: one row per roadmap `##`/`###` section: moved to (file, section), or "history, left
in git" with a reason. W6 and the review phase use it as the coverage mapping for the deletion.

**Test:** existing: `tests/unit/content-model/description.test.ts` (and the rest of `tests/unit/content-model`)
must stay green under the guard. No new test: prose has no behaviour (testing.md "Where a test goes": unit tests
read a file only for a fact code depends on).

### W2 Write `docs/writing.md` and take the author how-to out of `docs/operations.md` [x]

**Files:** new `docs/writing.md`, `docs/operations.md`, `docs/content-model.md` (links only).

Move `docs/operations.md` "Writing and publishing a post", "…a project story", "…a page" and "Editing Now, a
reading path or a career step" (lines 320–533 today) into `docs/writing.md`, and shape it as the one author
guide the roadmap describes: how to write, preview (signed preview links on production; the preview admin is
for testing only) and publish in the admin; what each field is for (point to `docs/content-model.md` per
collection rather than restating it); which built-in blocks the site styles (from W1's "What a body may
contain"); images and alt text (a picture with no alt text is drawn as decorative); code blocks (file name, no
highlighting, no copy button); drafts; the usual four-part shape of a project story and the `project-story`
reusable section; what agents may do (answer 1: no CMS account; they draft text and Don puts it in the admin);
and that the change shows per "After a publish" in `docs/operations.md`. `docs/operations.md` keeps "After a
publish" and gains one line pointing to `docs/writing.md`; its intro stops promising the writing sections. Cite
the EmDash docs pages it relies on (see "Docs citations"), reading them first (Principle IV); where a docs page
does not say something, say so.

**Test:** no behaviour: n/a (new prose; no test reads `docs/operations.md` or `docs/writing.md`). Run
`tests/unit/content-model` once in case a link edit touched `docs/content-model.md`.

**Coverage mapping for the test move (recorded in W8).** W2 moved four `it` blocks (the three named in the task,
plus the Slice 11 T086 corrections block that sat beside them) out of
`tests/unit/site/docs-operations-structure.test.ts` into the new
`tests/unit/site/docs-writing-structure.test.ts`. The assertions are copied verbatim; the only change is that
the one cross-document check (`After a publish` has the `projects` tag) now reads the section from
`docs/operations.md` through `opsDoc()`. `docs-operations-structure.test.ts` keeps its own `After a publish`
and tag checks. Every removed assertion has an equal destination; the two document-wide checks below were added in review round 1.

| Removed from `docs-operations-structure.test.ts` | Now asserted by (in `docs-writing-structure.test.ts`) |
| --- | --- |
| "tells Don how to write, preview and publish a post, and what the move lost (slice 8, FR-030)" | same name, on section "Writing and publishing a post" of `docs/writing.md` |
| "tells Don how to write, publish and move project stories, and how to go back (spec 056, FR-024b)" | same name, on "Writing and publishing a project story"; the `projects` tag check reads `docs/operations.md` "After a publish" |
| "tells Don how to edit Now, a reading path or a career step, and what is no longer checked (slice 11, FR-029)" | same name, on "Editing Now, a reading path or a career step" |
| "follows a rename, states the freeze and what is not edited while reverted, and writes the Access commands out in full" | same name, same section |
| "keeps the secrets out of the record" (whole `docs/operations.md`, which then held the four writing sections) | same name, run on the whole of `docs/writing.md` (added in review round 1) |
| "names only pnpm scripts that exist" (whole `docs/operations.md`) | same name, run on `docs/writing.md`, without the `content:pull` line because that guide does not name the script (added in review round 1) |

### W3 Rewrite the stale parts of `docs/setup.md` and the setup walkthrough [x]

**Files:** `docs/setup.md`, `.claude/skills/setup-walkthrough/SKILL.md`, `docs/design-source.md`.

`docs/setup.md` items 6 (Worker), 9 (Workers Builds), 14 (preview sign-in, the no-index part), 15 (Web
Analytics) and 16 (contact bindings): bring each in line with today's site (one Worker `dcc-web` that
server-renders pages and serves static files directly, previews on the same Worker behind Access, the preview
database and preview secrets, analytics on `www` only). `dcc-web-preview` the Worker stays as current fact,
named with #216; `dcc-web-preview` the D1 database stays as the preview questions database. Items 19–24 already
exist: check each against `wrangler.jsonc` and `src/lib/emdash-options.ts` and correct only what is wrong. Keep
every heading's number, title shape and `{#anchor}`, and the What/Where/How confirmed/Principle/Secrets layout.
Add to item 24 (admin set up) that the admin has one account, Don's; agents have no account yet, and a later
one would be a Contributor machine account (answer 1). Setup walkthrough: re-read "Contact bindings",
"Databases part" and "Content management (items 19 to 24)" against `docs/setup.md` after the edit and fix what
disagrees; keep the `dcc-web-preview` lines while #216 is open. `docs/design-source.md` "Content structure": say
where content now lives (EmDash) and how pages are drawn (templates), replacing any file-content wording; if it
cites `docs/design/`, drop that citation (W7 deletes the folder).

**Test:** existing: `tests/unit/setup-check` and `tests/unit/site-check` under the guard (they read anchors and
items). No new test.

### W4 Retire `/content` and update the pipeline skills and `_shared/` [x]

**Files:** `.claude/skills/content/` (delete), `.claude/skills/_shared/{open-pr,preview-check,verify-gate,visual-baselines}.md`,
`.claude/skills/{chore,deliver,tweak,squash}/SKILL.md`.

Delete the `/content` skill. Drop `/content` from each `_shared` "Included by" line and from the `chore` and
`tweak` descriptions (a content edit is now "done by Don in the admin, not a pipeline"). Replace `tweak` step 2
"No new or changed content collection schema, and no new content type" with the CMS wording (no change to the
content model: no new or changed collection or field). Read the triage and routing lines in all four skills
and fix any that name content files, content schemas, `src/content`, the old preview Worker as the preview, or a
four-tier gate (it is three tiers: skip-safe, docs, full). Fix the fixture-site wording in
`visual-baselines.md` if it still reads as two sites (one seeded server on 4321 since slice 11). Read
`docs/testing.md` and `scripts/ci/changed-paths.ts` for the tier facts; do not restate them, point to them.

**Test:** existing: `tests/unit/ci/changed-paths.test.ts` (unchanged; a deleted skills file is docs tier). No
new test: n/a (skills are prose read by agents).

### W5 Update `CLAUDE.md` [x]

**Files:** `CLAUDE.md`.

Remove the slice-13-as-future sentences (intro and "Orchestration skills") and both roadmap mentions. Say
`/deliver`, `/tweak`, `/squash` and `/chore` are the pipelines ("four pipelines" in the `_shared` sentence).
Add a short section "Content": content lives in the EmDash admin (production database `dcc-web-content`, media
bucket `dcc-web-media`); Don writes and publishes; agents have no CMS account, never sign in to the admin, never
publish or edit a published entry, and draft text for Don to put in (answer 1); point to `docs/writing.md`,
`docs/content-model.md` and `docs/operations.md`. Describe previews as one Worker: every non-`main` branch is a
Worker Preview of `dcc-web` behind Access, at `<alias>-dcc-web.drc-dev.workers.dev`; `dcc-web-preview` is kept
until #216.

**Test:** no behaviour: n/a (`CLAUDE.md` is skip-safe agent guidance; no test reads it).

### W6 Delete the roadmap and fix every reference to it [x]

**Files:** `docs/emdash-roadmap.md` (delete), `src/components/portable-text/BlockTable.astro`,
`src/lib/site-origin.ts`, `scripts/content-pull.ts`, `tests/component/portable-text/BlockTable.test.ts`,
`tests/e2e/a11y.spec.ts`, `tests/e2e/built-in-blocks.spec.ts`, `tests/e2e/visual.spec.ts`, and any doc a
fresh grep finds.

First check `roadmap-mapping.md` (W1): every section is either moved or marked history. Then delete the
roadmap. Repoint each comment to where its point now lives, comment text only: `site-origin.ts` to
`docs/setup.md#workers-builds`; `BlockTable.astro` keeps its history but drops the path (the issue number
stays); `content-pull.ts` "roadmap decision 14" to `docs/operations.md`; the four test comments to
`docs/testing.md`'s built-in-blocks bullet. Then run acceptance greps 1, 2, 4 and 5 and fix what remains, except
the constitution's Sync Impact Report.

**Test:** existing: `bash scripts/run-guarded.sh 300 pnpm exec eslint <touched code files>` and
`tests/component/portable-text/BlockTable.test.ts` under the guard. The three e2e files are comment-only; their
run is the orchestrator's gate. No coverage changes (no test moved or removed).

### W7 Delete `docs/design/` and rewrite the comments that cite it [x]

**Files:** `docs/design/` (delete: `blog.md`, `portfolio.md` and the image folders, 62 tracked files),
`src/components/post/FeaturedGrid.astro`, `src/components/post/LeadStory.astro`,
`src/components/post/TopicBanner.astro`, `src/layouts/PostLayout.astro`, `src/layouts/ProjectLayout.astro`,
`src/pages/writing/index.astro`, `.specify/chores/docs-skills-cms/roadmap-mapping.md` (mark the roadmap's
`docs/design/*` row "deleted in W7").

Before deleting, read `docs/design/blog.md` (Direction A) and `docs/design/portfolio.md` (Direction C) so each
comment can state the chosen direction in one plain sentence (what the layout does), naming the spec or pull
request where the comparison is kept in history (find it with `git log --follow -- docs/design/blog.md`). Edit
comment text only; no markup, class or logic changes. Then run acceptance grep 3.
`tests/unit/ci/changed-paths.test.ts` uses `docs/design/blog.md` and `docs/design/x.png` only as sample path
strings; leave them.

**Test:** existing: `bash scripts/run-guarded.sh 300 pnpm exec eslint <the six files>` under the guard. No
coverage change (no test moved or removed).

### W8 Sweep for consistency [x]

**Files:** every file touched by W1–W7.

Run all acceptance greps (1–8); read `docs/writing.md`, `docs/operations.md`, `CLAUDE.md`, `docs/setup.md`
item 24 and the agent-access lines together and remove any contradiction or duplicated passage (operations must
not restate writing). Check internal links (`docs/…#anchor`) resolve to a heading that exists and that nothing
links to `docs/design/` or the roadmap. Record before/after counts in this plan's Acceptance as a short
"Measured" list.

**Test:** existing: the acceptance item 9 Vitest command under the guard.

### W9 Re-scope the content issues, comment on #122 and #216, and open the agent-account follow-up [x]

**Files:** none in the repository except this plan ("Issue actions" list). GitHub issues only. Run
`gh auth switch --user drc-agents` before the first write and `gh auth switch --user drcdev` straight after the
last. Every body is one short plain-language description: no file paths, field names, decision lists or test
inventories (project convention for issues). For each of #160, #161, #164, #168, #170, #171, #178 and #189,
replace the body with the text below (`gh issue edit <n> --body-file <scratch file>`) and add the comment
"Re-scoped for the CMS in #226. The earlier wording is in this issue's edit history." Keep each issue's title
and labels.

- **#160** "The site has a collection of leadership case studies beside the project stories. Each one is an
  approved, anonymised story from Don's career, such as data modernisation, standing up AI support and
  compliance, or pandemic response planning, told around a decision: what the organisation faced, the options,
  what Don chose or recommended, and what happened, including times the advice was not to go ahead. A short line
  of scale tags shows the team size, budget band, stakeholders and timeline. Don writes and publishes each case
  study in the CMS, like a project story, and the site lists them and shows each on its own page."
- **#161** "The site has a gallery of decision records, kept in the CMS. Each record is a short card with its own
  link that gives the context, the options considered, the trade-offs, the decision and the outcome, and may name
  the project it came from. Six or twelve months later Don revisits a record in the CMS and marks the call as
  right, wrong or mixed, with a sentence on why, so readers can see how his judgement held up over time."
- **#164** "The writing section has a small set of flagship essays for executives, such as what a health
  authority should do about AI in the next eighteen months. Each essay is a post in the CMS, set apart from the
  other posts, and comes with a one-page brief that a reader can download and pass to their board or leadership
  team. Don uploads the brief with the essay."
- **#168** "The site has a 'How I lead' page: a one-page operating manual covering how Don sets direction, runs a
  team, handles conflict and makes decisions without formal authority, with short quotes from people who have
  worked for him or with him. Don writes and publishes it in the CMS like any other page."
- **#170** "The writing section has 'From the field' notes: short dated posts of a few paragraphs from Don's
  current data and AI work, published between the long essays so the site shows recent activity. Don writes them
  in the CMS as posts in their own category, and the writing section shows them apart from the long essays."
- **#171** "The Technology page is built around an interactive diagram of how the site works today: pages drawn
  on request and cached at Cloudflare's edge, the content admin with its database and media store, the questions
  panel with its database and Workers AI model, the bot check, the contact form's email path, and branch previews
  behind a sign-in. Clicking a part explains it briefly and opens its source code in the public repository. The
  page's text is written in the CMS; the diagram is part of the site's code, because a page body holds only
  standard blocks."
- **#178** "The reader works through a short branching scenario drawn from the Systems Leadership Wayfinder post,
  such as three departments that each define 'readmission' differently while the reader has no authority over any
  of them. They pick a response, see which mindset shift it reflects, and read Don's commentary on it. Workers AI
  could optionally give feedback on a free-text answer. Like the Wayfinder self-assessment, the scenarios are part
  of the site's code and have their own page, which the post links to."
- **#189** "When a reader finishes the Wayfinder self-assessment, the results show a bar for each of the five
  mindset shifts beside its score, grouped into strengths and growth areas, in colours that meet contrast in both
  themes. Screen readers hear the same scores and recommendations as before, and printing, the share link and the
  page without JavaScript keep working."
- **#122** (comment only; the issue stays open and the PR does not close it): "Work with me is now an entry in
  the CMS, and the launch checks this issue mentions were retired, so no code change is left. Two steps remain,
  both in the admin: publish the Work with me page, and point the home page's 'See how I can help' button at it."
- **#216** (comment only): "The roadmap this issue points to was deleted in #226. This issue's body is its whole
  spec."
- **New issue** "Draft-only CMS account for agents" (no label beyond what the repository uses for chores, if
  any), body: "Agents get their own account in the CMS with the Contributor role, so they can draft new entries
  for Don to review and publish. The account cannot publish or change a published entry, and the CMS's agent
  endpoint stays off." Add its number to the PR body's follow-ups.

Record each edit, comment and the new issue URL at the end of this plan under "Issue actions".

**Test:** no behaviour: n/a (GitHub issues). Check: `gh issue view <n> --comments` shows each body and comment.

## Plan corrections found during implement

Recorded by W8 for the review phase.

- Two docs-structure tests still read `docs/operations.md` and `docs/setup.md`, so the plan's W2 line "no test
  reads `docs/operations.md`" was wrong: `tests/unit/site/docs-operations-structure.test.ts` reads operations
  (and, with the new `docs-writing-structure.test.ts`, the moved sections now live in `docs/writing.md`), and
  the setup docs test reads `docs/setup.md`. The Vitest run in W8 covers both.
- W3 found item 9 of its list mostly current already; it needed little more than the stale lines.
- W4 found `deliver`, `squash`, `_shared/verify-gate.md` and `_shared/visual-baselines.md` needed no edits for
  the CMS.
- W6 and W7 changed comments only, in the named code files (no executable line changed).
- `docs/testing.md` names neither docs-structure test, so it gets no line for `docs-writing-structure.test.ts`.
- W8 fixed two things the sweep found: `docs/content-model.md` row 10 named an uncommitted
  `.emdash/schema.json` (removed from the list of committed baselines), and `docs/operations.md` had an
  "Unknown" paragraph with a doubled word and a stale "first commit happens with slice 8".
- The backticked-path check still reports `src/content/`, `public/fixture-media/`, `.emdash/seed.json` (generated
  at fixture-build time), `public/robots.txt` (a negative example) and `.specify/...` placeholders in skills;
  all are intentional and were present before this chore.

## Docs citations (Principle IV)

No tool's usage changes. The writing guide describes EmDash's admin, so W2 reads and cites the EmDash docs
source pages it relies on (as the roadmap did, from the `emdash-cms/emdash` docs at docs.emdashcms.com): working
with content, preview links, media, the built-in blocks and Portable Text rendering, sections (reusable
sections), and users and roles (for the Contributor wording of answer 1). Cloudflare facts moved from the
roadmap keep their original citations (Worker Previews: <https://developers.cloudflare.com/workers/previews/>).
`gh issue edit --body-file` and `gh issue comment` are used as documented by `gh help issue`.

## Risks

- **The CI tier is full, not docs.** W6 and W7 edit `.ts`, `.astro` and test files (comments only) and delete
  images under `docs/`, so CI runs the full gate (about 8 minutes). Locally the changed-paths tier is also full;
  per project memory the orchestrator asks Don before a local full `pnpm run verify` (parallel gates have crashed
  his machine) or, with his okay, runs the acceptance item 9 tests plus eslint on the touched files locally and
  lets CI run the full gate.
- **A lasting fact is lost with the roadmap or the design docs.** Mitigated by `roadmap-mapping.md` (W1), checked
  again in W6 and W7 and by the review phase; both stay readable in git history.
- **The content-model test breaks on a reshaped table.** W1 keeps the Lost rules column order and the
  test-held wording, and runs the test before handing back.
- **A setup anchor changes** and a setup-check message points nowhere. W3 keeps every anchor; the setup-check
  tests run in W3 and W8.
- **Outward-facing issue edits are wrong or unwanted.** They follow Don's answers, run from `drc-agents`, keep
  the earlier text in GitHub's edit history, and every one is listed in "Issue actions" so it can be reverted.
- **Docs drift from #216.** The `dcc-web-preview` lines stay correct until #216 merges; #216's own PR removes
  them (named in the follow-ups).

## [PREVIEW-CHECK] items

None. No page, header, route or build output changes (W6 and W7 edit comments only), so there is nothing to look
at on the preview.

## Issue actions

Done 2026-12-08 from `drc-agents` (active account restored to `drcdev`). Earlier wording is in each issue's edit history.

- Body rewritten to the plan's text, plus the comment "Re-scoped for the CMS in #226...": #160, #161, #164, #168, #170, #171, #178, #189.
- Comment only (issue stays open): #122, #216.
- New issue: #254 "Draft-only CMS account for agents" (https://github.com/drcdev/dcc-web/issues/254), no label (the repository has no chore label). Add it to the PR body's follow-ups.
- Note: #161's new text drops the old sentence naming where records come from (the Inter font project and shareable healthcare data work); the plan's text was used verbatim.

## Review round 1 fixes

Closed from `report.md`:

- HIGH-1: `docs/operations.md` heading restored to `## Backups`; the headings test now also requires each heading alone on its line.
- HIGH-2: `docs/content-model.md` ("What a body may contain", table row, Lost guarantees row 37) and `docs/writing.md` now say tables are the one renderer the site has: `BlockTable` draws them as a labelled scroll region that takes keyboard focus.
- HIGH-3: `docs/operations.md` states the purge rate limit and silent failure ("After a publish") and the Cloudflare Images free allowance ("Known risks"); mapping row 33 corrected. Current Cloudflare docs say the purge limit is 5 a minute (burst 25) on Free only, with higher limits on paid plans, so "on any plan" is dropped; the docs do not say a refused purge is silent, so that stays as the earlier build finding. Images: 5,000 unique transformations a month, error 9422 past it, no charge, unchanged.
- HIGH-4: the two document-wide checks were added to `tests/unit/site/docs-writing-structure.test.ts` (each seen to fail on an offending line and pass once removed); mapping row added above.
- LOW-1 (four `it` blocks), LOW-2 (comments say "the chosen blog layout" in `TopicBanner.astro` and `PostLayout.astro`), LOW-3 (diagram goes through the `diagram` field in `content-model.md`), LOW-4 (one agent-rule phrasing in `CLAUDE.md`, `docs/writing.md`, `docs/operations.md`, `docs/setup.md`), LOW-5 (service-token policy removed from `docs/setup.md`), LOW-6 (Access paragraph in `docs/writing.md` restored), LOW-9 (`scripts/content-pull.ts` cites "Why the site is set up this way").

Not closed: LOW-7 and LOW-8 (left for the PR body).

## Review round 2 fixes

- HIGH-A: `docs/content-model.md` (renderer list, Lost guarantees row 38) and `docs/operations.md` (Known risks) no longer say EmDash draws or marks up tables; `BlockTable` is named as the table's markup. No other sentence in `docs/` or `CLAUDE.md` attributes table markup to EmDash.
- HIGH-B: `docs/operations.md` ties the purge limit to the zone's Cloudflare Free plan (setup item 3, "Cloudflare zone"; item 2 is local credentials) and says Workers Paid does not change it.
- LOW-1: row 35 of `docs/content-model.md` names `BlockTable`.
- LOW-2: the comment in `tests/e2e/built-in-blocks.spec.ts` names the seeded page in `seed/fixtures.json` instead of a nonexistent fixture file.
