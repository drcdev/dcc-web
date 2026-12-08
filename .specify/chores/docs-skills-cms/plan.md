# Chore plan: docs-skills-cms (issue #226)

Branch `chore/docs-skills-cms`. Slice 13 of `docs/emdash-roadmap.md` ("Slice 13: documentation, skills and
issues", "Documentation overhaul"). The PR says `Closes #226` (and `Closes #122`, see W8). Compare against
`origin/main`; the local `main` ref is stale in this worktree.

## Goal

Bring the documentation, the pipeline skills and the open content issues into line with the CMS
([issue #226](https://github.com/drcdev/dcc-web/issues/226)). Write one author guide, `docs/writing.md`, from
the how-to sections that now sit at the end of `docs/operations.md` (the three old author docs were deleted in
earlier slices, so this is a new file, not a replacement). Move the roadmap's lasting content (the decisions
still in force, the lost functions, the risks, going back, and one testing rule) into `docs/operations.md`,
`docs/content-model.md` and `docs/testing.md`, then delete `docs/emdash-roadmap.md` and every pointer to it.
Bring `docs/setup.md`, `docs/design-source.md`, the setup walkthrough, the four pipeline skills, `_shared/` and
`CLAUDE.md` up to date; retire the `/content` skill. Record Don's decision on agent access to the CMS. Close
#122 and re-scope #160, #161, #164, #168, #170, #171, #178 and #189 against the CMS. No user-visible
behaviour changes: every file edited is documentation, a skill, a code comment or a GitHub issue.

## Facts checked for this plan

- Slice 3 (#216, retire the `dcc-web-preview` Worker) is **still open**. So the `dcc-web-preview` *Worker*
  stays in `docs/setup.md` and the setup walkthrough as current fact, named with #216. The `dcc-web-preview`
  *D1 database* (preview questions cache) stays after #216 too, because D1 has no rename.
- The constitution (5.0.1) already holds the review rule of decision 4: Principle III says only Don publishes,
  an agent may create a draft, and an agent MUST NOT publish, change a published entry, or hold an account or
  token whose role allows either. Principle VII already allows a machine account for agents. The condition
  decision 14 set for a draft-only token ("once the review rule is in the constitution") is met, and no option
  for agent access needs a constitution amendment.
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
  `docs/design/blog.md` or `docs/design/portfolio.md` (`FeaturedGrid.astro`, `LeadStory.astro`, `TopicBanner.astro`,
  `PostLayout.astro`, `ProjectLayout.astro`, `src/pages/writing/index.astro`).
- CI tier (`scripts/ci/changed-paths.ts`): `docs/*.md` and non-code files under `.claude/skills/` are docs tier;
  `CLAUDE.md` and `.specify/` are skip-safe; any `.ts`/`.astro` file, and any non-`.md` file under `docs/` (the
  `docs/design/` images), makes the run **full**. Repointing the code comments (W6) therefore makes this PR full
  tier (see Risks).
- The home page's "See how I can help" button is content in the CMS (no match in `src/` or `seed/`), and the
  launch setup checks #122 mentions were retired (chore `retire-launch-checks`). Everything left in #122 is an
  admin action by Don.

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
3. **`/content` retired.** `test ! -e .claude/skills/content`, and
   `git grep -nE "(^|[^a-zA-Z_/-])/content([^a-zA-Z_/-]|$)" -- CLAUDE.md .claude docs` prints nothing.
   Before: 8 files (`_shared/{open-pr,preview-check,verify-gate,visual-baselines}.md`, `chore/SKILL.md`,
   `content/SKILL.md`, `tweak/SKILL.md`, `CLAUDE.md`), plus the roadmap.
4. **Slice 13 is not described as future.** `git grep -n "slice 13" -- docs CLAUDE.md .claude/skills` prints
   nothing. Before: `CLAUDE.md` 2, `content/SKILL.md` 1.
5. **One writing guide.** `test -f docs/writing.md`, and
   `grep -cE "^## (Writing and publishing|Editing Now)" docs/operations.md` prints `0` (before: `4`).
   `grep -c "docs/writing.md" docs/operations.md CLAUDE.md` is at least 1 in each.
6. **Stale skill wording gone.** `grep -n "content collection schema" .claude/skills/*/SKILL.md` prints nothing
   (before: `tweak/SKILL.md:43`). `grep -n "serving static assets" docs/setup.md` prints nothing (before: line 156).
7. **Agent access recorded.** `CLAUDE.md`, `docs/writing.md` and `docs/operations.md` each state the agent
   access rule Don chose (see the `[NEEDS DECISION]` below), with no contradiction:
   `grep -n "Contributor\|agent" CLAUDE.md docs/writing.md docs/operations.md` is read by the review phase.
8. **Tests green, docs tier.** Under the guard:
   `bash scripts/run-guarded.sh 600 pnpm exec vitest run tests/unit/content-model tests/unit/setup-check tests/unit/site-check tests/unit/ci`
   is green, and the orchestrator's tiered gate is green. The tier is **full** because of W6's comment edits
   (and W9 if Don chooses to delete `docs/design/`); see Risks for how the gate is run.
9. **Issues.** #122 has a closing comment and is closed by the PR's `Closes #122`; each of #160, #161, #164,
   #168, #170, #171, #178 and #189 carries the re-scope written in W8 (as a comment or body edit, per Don's
   decision); #216 carries a comment that the roadmap is gone and the issue body is its whole spec.
   Check: `gh issue view <n> --comments` for each.

## Scope

**In:** `docs/writing.md` (new), `docs/operations.md`, `docs/content-model.md`, `docs/testing.md` (one rule),
`docs/setup.md`, `docs/design-source.md` ("Content structure"), `docs/emdash-roadmap.md` (deleted),
`CLAUDE.md`, `.claude/skills/{chore,deliver,tweak,squash,setup-walkthrough}/SKILL.md`,
`.claude/skills/_shared/*.md`, `.claude/skills/content/` (deleted), the code comments listed above, and the
GitHub issues named above. `docs/design/*` only if Don chooses deletion.

**Out:**
- `specs/` and `.specify/chores/`: history, left as they are.
- `VOICE.md`: no change (roadmap).
- The constitution: no edit (see "Decisions made").
- Slice 3 (#216): retiring the `dcc-web-preview` Worker and the docs lines that name it is #216's work.
- Any agent account, token, MCP endpoint or setup-check item, unless Don chooses option (b) below; option (c)
  is never in this chore.
- Building any of the re-scoped features.
- Sharding the `e2e` job (slice 12 follow-up, its own chore).

**Follow-ups for the PR body:** #216 (retire `dcc-web-preview`, then drop its lines from `docs/setup.md`, the
walkthrough and `CLAUDE.md`); the agent-access follow-up issue if Don picks (a); the `e2e` sharding chore.

## Constitution Check

- I. Test-First: no behaviour changes; the existing doc-reading unit tests (content model, setup check, changed
  paths) stay green and are not weakened. No new test is needed for prose. Pass.
- II. Automated Release Gate: the PR runs the tiered gate in CI; nothing bypasses it. Pass.
- III. Human Review: one PR from `drc-agents`, Don approves. The docs restate III's rule (only Don publishes; an
  agent may draft and never publishes or edits a published entry). Issue edits are outward actions done only as
  planned in W8. Pass.
- IV. First-Party Before Custom: the writing guide describes EmDash's own admin features and built-in blocks,
  cited from the EmDash docs; nothing custom is added. Pass.
- V. Cached by Default: unchanged; `docs/operations.md` "After a publish" stays as the cache description. Pass.
- VI. Content in the CMS, Code in Git: the docs now say where content lives and who publishes it. Pass.
- VII. Private Data: no account is added unless Don picks (b), which VII already allows as a machine account
  holding no personal data. No secret is printed. Pass.
- VIII. Cloudflare Best Practices: no configuration change; setup docs keep the Cloudflare citations they have.
  Pass.
- IX. Cost Ceiling: no new resource or cost. Pass.
- X. Accessible, Fast and Private: no page changes. Pass.
- XI. Spec Kit Workflow: run as `/chore` (no user-visible behaviour change), plan in `.specify/chores/`. Pass.

## Decisions made (not forks)

- **The constitution's one mention of the roadmap stays.** It is in the dated Sync Impact Report (an HTML
  comment recording the 5.0.0 → 5.0.1 amendment), which is history, like `specs/`. Changing it would need the
  `speckit-constitution` skill and a version bump for no change in any rule.
- **Close #122.** The page, its menu link and the home button are all CMS content now, and the launch checks it
  mentions are retired, so nothing in it is pipeline work. The closing comment lists the two admin steps (publish
  Work with me; point the home page's button at it) so the reminder is not lost.
- **Repoint the code comments that cite the roadmap** rather than leave dangling paths. They are comment-only
  edits with no behaviour change; they make the CI tier full (see Risks).
- **#216 is not re-scoped**, only told that its body is now its whole spec, because its body already is.
- **The roadmap's "Slice N status" and slice history are not moved.** They are history and stay in git; the
  pull requests and issues are named where a doc still needs them.
- **Slice wording held by tests stays** (for example "Filled in slice 10" in `docs/content-model.md`). It reads
  as dated history once the roadmap is gone, and changing it would mean editing the test, which this chore does
  not need.

## [NEEDS DECISION] Agent access to the CMS (decisions 4 and 14)

Question: Do agents get a CMS account for drafting now, now that the constitution holds the review rule?

- **(a) Recommended: no agent account or token yet; write the rule down.** The docs (`CLAUDE.md`,
  `docs/writing.md`, `docs/operations.md`) say that agents have no CMS account, never sign in to the admin and
  never publish; an agent drafts text in the conversation or a scratch file and Don pastes it into the admin.
  The docs also say what a later account would be: a Contributor machine account, which can draft new entries
  only (it cannot publish or edit a published entry, so edits to live entries stay Don's), with the MCP endpoint
  still off. W8 opens a plain follow-up issue for it. This chore stays documentation only.
- **(b) A Contributor machine account and API token now, MCP off.** Don creates the account and token in the
  admin; agents create drafts through EmDash's REST API with the token from a gitignored `.env` entry. This chore
  then also adds a setup item 25 to `docs/setup.md` and a step to the setup walkthrough, and a setup-check item
  that confirms the account exists with the Contributor role (code: a new unit test first, full tier). Before
  any of that, the item must confirm from the EmDash docs that a Contributor's token cannot publish or change a
  published entry (Principle III's MUST); if the docs do not say so, the item stops and reports. Adds one work
  item (W10) and a Don step.
- **(c) As (b), and turn the MCP endpoint on.** `mcp: true` in `src/lib/emdash-options.ts` adds a signed-in
  server endpoint (Principles V and VIII), so it is a feature with its own spec, tests and preview check, not
  this chore. Choosing (c) means doing (a) here and running (c) later through `/deliver`.

No option needs a constitution amendment: Principles III and VII already cover a Contributor machine account.

## [NEEDS DECISION] `docs/design/*` (the roadmap says "Proposal: delete. Don's call")

Question: Delete the closed design comparisons `docs/design/blog.md`, `docs/design/portfolio.md` and their 60
images?

- **(a) Recommended: keep them.** Six layout and component comments cite them as the reason for the current
  design ("Direction A of docs/design/blog.md", "Direction C, docs/design/portfolio.md"), so they are still the
  design rationale of live code. Only their old preview addresses are stale; W4 adds one line at the top of each
  saying those addresses no longer answer. No image is touched.
- **(b) Delete them.** W9 deletes `docs/design/` and rewrites the six code comments to state the chosen
  direction in a sentence, naming the pull request where the comparison is kept in history. It also removes the
  design rows from the roadmap mapping. Same full tier as W6 already causes.

## [NEEDS DECISION] How the content issues are re-scoped

Question: Re-scope #160, #161, #164, #168, #170, #171, #178 and #189 by a comment or by editing the body?

- **(a) Recommended: a comment on each, body untouched.** The body stays Don's words; a short plain comment from
  `drc-agents` says how the issue now sits against the CMS (W8 gives each text). `/deliver` and `/chore` already
  read an issue's comments. Bodies that state something now false (#171's "static pages", #189's file paths) keep
  it, with the comment correcting it.
- **(b) Edit the body to the CMS wording, and comment that it changed.** Each body becomes the plain description
  in W8 (GitHub keeps the edit history). The issue then reads correctly on its own, at the cost of rewriting
  Don's text.

## Work items

Order: W1 → W2 → W3 → W4 → W5 → W6 → W7 → W8 (→ W9, W10 only if chosen). W1 and W2 move content before W6
deletes the roadmap; W6 deletes it and fixes every remaining reference in one sitting. Each item reads
`CLAUDE.md`, `VOICE.md` and the files it names; keeps the repository's plain style (short declarative sentences,
no marketing words); makes no behaviour change; and commits nothing (the orchestrator commits).

### W1 Move the roadmap's lasting content into the operations, content-model and testing docs

**Files:** `docs/emdash-roadmap.md` (read only), `docs/operations.md`, `docs/content-model.md`,
`docs/testing.md`, new `.specify/chores/docs-skills-cms/roadmap-mapping.md`.

Read the roadmap's "Decisions" (table, "Answers and review findings", "Decision 15"), "Slice 0 results",
"Functionality that may be lost" (all subsections), "Test simplification", "Risks", "Rollback" and "Sources and
confidence". Move what still governs the site, written as current fact (not as a plan or a decision record):

- `docs/operations.md`, new section "Why the site is set up this way" (after the intro): one short paragraph
  or row each for decision 2 (server-rendered, edge-cached, purge on publish; point to "After a publish"),
  4 (only Don publishes; wording per the agent-access decision), 5 (no git mirror; backups cover recovery),
  6 (stays on Workers Free, Workers Paid USD 5 is the fallback), 7 (Access on the admin and on every preview,
  CI crawl with a service token), 8 (previews on `workers.dev`), 9 (one shared preview database, a copy of
  production refreshed by `content:pull` when Don chooses; the preview admin is a place to test, not to write),
  10 (separate content database; the questions database is separate), 13 (`dcc-web-preview` kept until #216),
  14 (agent access, per the decision). Add "Known risks" (the roadmap's Risks rows that still apply: EmDash
  upgrade pace and built-in block markup, a built-in block failing CSP or accessibility, project stories drifting
  from the four-part shape, model drift between databases, a bad publish, a refused save on Workers Free, Worker
  Previews in beta) and "Going back" (after slice 11 there is no file content to return to: recovery is a
  restore from backup, and a code change is reverted by pull request). Replace the intro's "roadmap decision 14"
  and the "Production content is filling slice by slice…" paragraph with current fact.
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

### W2 Write `docs/writing.md` and take the author how-to out of `docs/operations.md`

**Files:** new `docs/writing.md`, `docs/operations.md`, `docs/content-model.md` (links only).

Move `docs/operations.md` "Writing and publishing a post", "…a project story", "…a page" and "Editing Now, a
reading path or a career step" (lines 320–533 today) into `docs/writing.md`, and shape it as the one author
guide the roadmap describes: how to write, preview (signed preview links on production; the preview admin is
for testing only) and publish in the admin; what each field is for (point to `docs/content-model.md` per
collection rather than restating it); which built-in blocks the site styles (from W1's "What a body may
contain"); images and alt text (a picture with no alt text is drawn as decorative); code blocks (file name, no
highlighting, no copy button); drafts; the usual four-part shape of a project story and the `project-story`
reusable section; what agents may do (per the agent-access decision); and that the change shows per "After a
publish" in `docs/operations.md`. `docs/operations.md` keeps "After a publish" and gains one line pointing to
`docs/writing.md`; its intro stops promising the writing sections. Cite the EmDash docs pages it relies on
(see "Docs citations"), reading them first (Principle IV); where a docs page does not say something, say so.

**Test:** no behaviour: n/a (new prose; no test reads `docs/operations.md` or `docs/writing.md`). Run
`tests/unit/content-model` once in case a link edit touched `docs/content-model.md`.

### W3 Rewrite the stale parts of `docs/setup.md` and the setup walkthrough

**Files:** `docs/setup.md`, `.claude/skills/setup-walkthrough/SKILL.md`, `docs/design-source.md`.

`docs/setup.md` items 6 (Worker), 9 (Workers Builds), 14 (preview sign-in, the no-index part), 15 (Web
Analytics) and 16 (contact bindings): bring each in line with today's site (one Worker `dcc-web` that
server-renders pages and serves static files directly, previews on the same Worker behind Access, the preview
database and preview secrets, analytics on `www` only). `dcc-web-preview` the Worker stays as current fact,
named with #216; `dcc-web-preview` the D1 database stays as the preview questions database. Items 19–24 already
exist: check each against `wrangler.jsonc` and `src/lib/emdash-options.ts` and correct only what is wrong. Keep
every heading's number, title shape and `{#anchor}`, and the What/Where/How confirmed/Principle/Secrets layout.
Add the agent-access line to item 24 (admin set up) per the decision. Setup walkthrough: re-read "Contact
bindings", "Databases part" and "Content management (items 19 to 24)" against `docs/setup.md` after the edit and
fix what disagrees; keep the `dcc-web-preview` lines while #216 is open. `docs/design-source.md` "Content
structure": say where content now lives (EmDash) and how pages are drawn (templates), replacing any file-content
wording.

**Test:** existing: `tests/unit/setup-check` and `tests/unit/site-check` under the guard (they read anchors and
items). No new test.

### W4 Retire `/content` and update the pipeline skills and `_shared/`

**Files:** `.claude/skills/content/` (delete), `.claude/skills/_shared/{open-pr,preview-check,verify-gate,visual-baselines}.md`,
`.claude/skills/{chore,deliver,tweak,squash}/SKILL.md`; also `docs/design/blog.md` and `docs/design/portfolio.md`
(one top line each) only if Don chose to keep them.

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

### W5 Update `CLAUDE.md`

**Files:** `CLAUDE.md`.

Remove the slice-13-as-future sentences (intro and "Orchestration skills") and both roadmap mentions. Say
`/deliver`, `/tweak`, `/squash` and `/chore` are the pipelines ("four pipelines" in the `_shared` sentence).
Add a short section "Content": content lives in the EmDash admin (production database `dcc-web-content`, media
bucket `dcc-web-media`), Don writes and publishes, agents never publish or edit a published entry and (per the
decision) have no CMS account; point to `docs/writing.md`, `docs/content-model.md` and `docs/operations.md`.
Describe previews as one Worker: every non-`main` branch is a Worker Preview of `dcc-web` behind Access, at
`<alias>-dcc-web.drc-dev.workers.dev`; `dcc-web-preview` is kept until #216.

**Test:** no behaviour: n/a (`CLAUDE.md` is skip-safe agent guidance; no test reads it).

### W6 Delete the roadmap and fix every reference to it

**Files:** `docs/emdash-roadmap.md` (delete), `src/components/portable-text/BlockTable.astro`,
`src/lib/site-origin.ts`, `scripts/content-pull.ts`, `tests/component/portable-text/BlockTable.test.ts`,
`tests/e2e/a11y.spec.ts`, `tests/e2e/built-in-blocks.spec.ts`, `tests/e2e/visual.spec.ts`, and any doc a
fresh grep finds.

First check `roadmap-mapping.md` (W1): every section is either moved or marked history. Then delete the
roadmap. Repoint each comment to where its point now lives, comment text only: `site-origin.ts` to
`docs/setup.md#workers-builds`; `BlockTable.astro` keeps its history but drops the path (the issue number
stays); `content-pull.ts` "roadmap decision 14" to `docs/operations.md`; the four test comments to
`docs/testing.md`'s built-in-blocks bullet. Then run acceptance greps 1–4 and fix what remains, except the
constitution's Sync Impact Report.

**Test:** existing: lint and typecheck of the touched code files
(`bash scripts/run-guarded.sh 300 pnpm exec eslint <files>`, `pnpm exec astro check` is not needed for a
comment), and `tests/component/portable-text/BlockTable.test.ts` under the guard. The three e2e files are
comment-only; their run is the orchestrator's gate. No coverage changes (no test moved or removed).

### W7 Sweep for consistency

**Files:** every file touched by W1–W6.

Run all acceptance greps; read `docs/writing.md`, `docs/operations.md`, `CLAUDE.md` and the agent-access lines
together and remove any contradiction or duplicated passage (operations must not restate writing). Check
internal links (`docs/…#anchor`) resolve to a heading that exists. Record before/after counts in this plan's
Acceptance as a short "Measured" list.

**Test:** existing: the item-8 Vitest command under the guard.

### W8 Close #122 and re-scope the content issues

**Files:** none in the repository. GitHub issues only. Run `gh auth switch --user drc-agents` before the first
write and `gh auth switch --user drcdev` straight after the last. Write each text in plain declarative language:
no file paths, field names, decision lists or test inventories (project convention for issues). Form per the
re-scope decision: (a) a comment, or (b) a body rewrite plus a one-line comment "Re-scoped for the CMS (#226)".

- **#122** (comment, then closed by the PR's `Closes #122`): "Work with me is now an entry in the CMS. What is
  left is done in the admin: publish the page, and point the home page's 'See how I can help' button at it. The
  launch checks this issue mentions were retired, so nothing in the code needs to change."
- **#160** Leadership case studies are a new collection in the CMS beside project stories, which Don adds as a
  model change (tried on the preview database first). Each case study is written and published in the admin as
  one body of built-in blocks; the scale tags are fields of the entry. The site adds a listing and a page for
  them, drawn on request like project stories.
- **#161** Decision records are a collection in the CMS. Each record is written in the admin and may name the
  project it came from; the revisit verdict (right, wrong or mixed, with a sentence) is a field Don fills in when
  he revisits it, and publishing that change updates the card. The site adds the gallery and the record page.
- **#164** Executive essays are posts in the CMS marked by a Category. The one-page brief is a file uploaded to
  the media library and linked from the essay. The site work is how the writing section sets these essays apart
  and offers the download.
- **#168** "How I lead" is a page written and published in the admin. The quotes sit in the page body as quotes
  unless they need their own layout; only then is there site work.
- **#170** Field notes are posts in the CMS in a "From the field" Category. Don writes and publishes them in the
  admin. The site work is how the writing section shows them between the longer essays.
- **#171** The Technology page is a page in the CMS, and a page body holds only built-in blocks, so the
  interactive diagram is drawn by the page's template from code beside the body. It describes the site as it is
  now: pages rendered on request and cached at Cloudflare's edge, the admin and content database, the media
  bucket, the questions panel with its own database and Workers AI, the bot check, the contact form's email path,
  and branch previews on the same Worker behind a sign-in.
- **#178** A post body holds only built-in blocks, so the scenarios live in code, like the Wayfinder
  self-assessment, and are shown on their own interactive page that the Wayfinder post links to.
- **#189** The self-assessment is defined in code and shown on its own page, so this work is unchanged by the
  CMS. Plain restatement: the results show a bar for each of the five shifts beside its score, grouped into
  strengths and growth areas, with colours that meet contrast in both themes; screen readers hear the same
  scores and recommendations; printing, the share link and the no-JavaScript page keep working.
- **#216** (comment only): "The roadmap this issue points to was deleted in #226; this issue's body is its whole
  spec."
- If the agent-access decision is (a): open one issue "Draft-only CMS account for agents" with the plain
  description: agents get a Contributor account in the CMS so they can draft new entries for Don to review and
  publish; they cannot publish or edit a published entry. Add its number to the PR body's follow-ups.

Record each comment or edit URL at the end of this plan under "Issue actions".

**Test:** no behaviour: n/a (GitHub issues). Check: `gh issue view <n> --comments` shows each text.

### W9 Delete `docs/design/` (only if Don chooses (b) for the design docs)

**Files:** `docs/design/` (delete), the six source comments listed in "Facts checked", `roadmap-mapping.md` (n/a
if W6 has run; note it here instead).

Delete the folder and rewrite each comment to name the chosen direction in a sentence with the spec or pull
request that holds the comparison. `tests/unit/ci/changed-paths.test.ts` uses `docs/design/blog.md` and
`docs/design/x.png` only as sample path strings; leave them.

**Test:** existing: eslint on the six files under the guard. No coverage change.

### W10 Agent machine account (only if Don chooses (b) for agent access)

**Files:** `docs/setup.md` (new item 25 with its anchor), `.claude/skills/setup-walkthrough/SKILL.md`,
`scripts/setup-check/items.ts` and a new check under `scripts/setup-check/checks/`, its test under
`tests/unit/setup-check/checks/`, `.env.example` if one names local secrets.

First read the EmDash docs on roles and API tokens and quote the line that shows a Contributor's token cannot
publish or edit a published entry; if no page says so, stop and report. Then write the check's unit test first
(primary layer: unit, a check's result for a mocked API answer), then the check, the setup item and the
walkthrough step. Don creates the account and token himself.

**Test:** new-first, unit: the check reports complete only for an account with the Contributor role.

## Docs citations (Principle IV)

No tool's usage changes in W1–W8. The writing guide describes EmDash's admin, so W2 reads and cites the EmDash
docs source pages it relies on (as the roadmap did, from the `emdash-cms/emdash` docs at docs.emdashcms.com):
working with content, preview links, media, the built-in blocks and Portable Text rendering, sections (reusable
sections), and users and roles. W10, if chosen, cites the EmDash pages on roles and API tokens. Cloudflare facts
moved from the roadmap keep their original citations (Worker Previews:
<https://developers.cloudflare.com/workers/previews/>).

## Risks

- **The CI tier is full, not docs.** W6 edits `.ts`, `.astro` and test files (comments only), so CI runs the
  full gate (about 8 minutes). Locally the changed-paths tier is also full; per project memory the orchestrator
  asks Don before a local full `pnpm run verify` (parallel gates have crashed his machine) or, with his okay,
  runs the docs-tier checks plus eslint on the touched files locally and lets CI run the full gate.
- **A lasting fact is lost with the roadmap.** Mitigated by `roadmap-mapping.md` (W1), checked again in W6 and
  by the review phase; the roadmap stays readable in git history.
- **The content-model test breaks on a reshaped table.** W1 keeps the Lost rules column order and the
  test-held wording, and runs the test before handing back.
- **A setup anchor changes** and a setup-check message points nowhere. W3 keeps every anchor; the setup-check
  tests run in W3 and W7.
- **Outward-facing issue edits are wrong or unwanted.** They are done only after Don's re-scope decision, from
  `drc-agents`, in plain wording, and every one is listed in "Issue actions" so it can be reverted.
- **Docs drift from #216.** The `dcc-web-preview` lines stay correct until #216 merges; #216's own PR removes
  them (named in the follow-ups).

## [PREVIEW-CHECK] items

None. No page, header, route or build output changes, so there is nothing to look at on the preview.
