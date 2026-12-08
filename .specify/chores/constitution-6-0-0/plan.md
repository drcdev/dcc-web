# Chore plan: Constitution 6.0.0, nine principles, each rule stated once

Branch `chore/constitution-6-0-0`. Issue: https://github.com/drcdev/dcc-web/issues/259.
Source plan: `docs/complexity-review.md`, phase A (A1–A6), on `origin/chore/complexity-review` (PR #258).

## Goal

Rewrite `.specify/memory/constitution.md` as version 6.0.0 with the speckit-constitution skill, so that
each rule is stated once and every statement matches the repository. It goes from 347 lines and 11
principles to about 150 lines and 9. Tests are defined as checks of behaviour, accessibility and
standards; test-first is narrowed to code and behaviour-changing configuration; the per-plan
Constitution Check and the cite-the-docs-page rule are replaced by "the plan names any principle it
touches"; site settings and widget areas join the authored content; the agent CMS account question
(#254) is settled as Don decided on 2026-12-08 (one draft-only Contributor machine account is
permitted, none exists yet, MCP stays off). Per-endpoint detail moves to a new, short
`docs/architecture.md`. Everything that cites a principle by numeral or a removed section is remapped
to the new numbering, outside the history directories. No control is loosened.

## Acceptance

Mechanical checks, run from the worktree root:

1. `grep -c '^\*\*Version\*\*: 6.0.0' .specify/memory/constitution.md` is 1, and the Sync Impact Report
   says `5.0.1 → 6.0.0`.
2. `grep -c '^### ' .specify/memory/constitution.md` is 9, and the headings are, in order: I. Tests and
   the Release Gate; II. Human Review of Every Change; III. First-Party Before Custom; IV. Architecture;
   V. Content in the CMS, Code in Git; VI. Privacy and Secrets; VII. Access and Security; VIII. Cost
   Ceiling; IX. Accessible, Fast and Private.
3. `wc -l .specify/memory/constitution.md` is at most 230 lines at a 100-column wrap (before: 347).
   The review's "about 150" was an estimate, and keeping every control came first.
4. The constitution contains none of: `prerender`, `both Workers`, `emdash-roadmap`, `Constitution
   Check`, `NEEDS`, `TODO`, `Fly.io`, `Spec Kit's built-in process`.
5. Stale-citation grep is empty:
   ```sh
   git grep -nP 'Constitution Check|Security Baseline|Technology Constraints|Development Workflow|Constitution 5\.0|emdash-roadmap|both Workers|Cloudflare Best Practices|Secure by Default|Free-Tier First|Cached by Default|Automated Release Gate|Private Data: Minimal|Spec Kit Workflow|Principles? (X|XI)(?![A-Za-z])' \
     -- . ':!specs' ':!.specify/chores' ':!.specify/bugs' ':!.specify/templates/constitution-template.md'
   ```
   `constitution-template.md` is Spec Kit's own example scaffold, not a citation.
6. `git grep -nP '"XI?"' -- scripts/setup-check tests/unit/setup tests/unit/setup-check` is empty, and
   `ConstitutionPrinciple` in `scripts/setup-check/types.ts` is `"I"` to `"IX"`.
7. Every row of the rule mapping table below is resolved in the new text (the review phase walks it), and
   every control in "What stays as it is" (complexity review) is findable in 6.0.0.
8. Every row of the citation remap table below is applied.
9. `docs/architecture.md` exists, and every repository path it names in backticks exists
   (`for p in $(grep -oE '\`(src|worker|scripts|tests|migrations|public|docs|seed)/[^\` ]+\`' docs/architecture.md | tr -d '\`'); do test -e "$p" || echo MISSING $p; done` prints nothing; route patterns with
   brackets are written as `src/pages/...` file paths so they exist literally).
10. `CLAUDE.md` names `docs/architecture.md` and says Constitution 6.0.0.
11. Green, under the guard: `tests/unit/setup/items.test.ts`, `tests/unit/setup/docs-structure.test.ts`,
    `tests/unit/setup/drift.test.ts`, `tests/unit/setup-check/` (all), `tests/unit/site/docs-writing-structure.test.ts`,
    `tests/unit/site/docs-content-structure.test.ts`, `tests/unit/ci/changed-paths.test.ts`; type check and lint.
12. The full `verify` gate is green in CI (the change lands in the full tier, see Risks).

## Scope

**In:**
- The 6.0.0 amendment, made only through the `speckit-constitution` skill.
- New `docs/architecture.md`, and a pointer to it in `CLAUDE.md`.
- `CLAUDE.md` version line and agent-account sentence; the matching agent-account sentence in
  `docs/writing.md`, `docs/operations.md` and `docs/setup.md` (minimal edits; `docs/writing.md` keeps the
  words "no CMS account", which `tests/unit/site/docs-writing-structure.test.ts:34` pins and which stay true).
- Remapping every principle numeral and removed-section name outside `specs/`, `.specify/chores/`,
  `.specify/bugs/`: the setup-check registry, its type and tests, `docs/setup.md`, `.github/CODEOWNERS`,
  `docs/testing.md`, code and test comments, the pipeline skills, `speckit-plan` and the plan template.
- In the pipeline skills and plan template, only what the amendment makes wrong: numerals; the
  Constitution Check becomes "the plan names any principle it touches and how it complies"; the
  cite-the-docs-page demand goes (A3) while "first-party before custom" stays; docs and skill-wording
  work items no longer need a test (A2).

**Out (later phases own them):**
- Removing the visual project, baselines, display-pinning tests or doc-wording tests (B1, C3). 6.0.0 says
  pixel comparison is not a test layer; the existing visual project stays in the gate as configured until
  #260 removes it in its own reviewed change. No check is weakened here.
- Restructuring, merging or shortening the pipelines, removing phases, visual-baseline steps or
  `_shared/` files, fixing the tasks template's "optional tests", or other stale skill lines (C1, C2).
  One exception: the `/deliver` plan-row sentence that names "Fly.io" is rewritten for A3 anyway, and
  the rewrite drops that word.
- Slimming the setup check or retiring `docs/setup.md` sections (C3, D1); trimming `CLAUDE.md` beyond the
  lines above (C3).
- Removing prerender settings, `sharp` or stale comments about prerendering (D2, D3). The one comment that
  cites a principle for a prerender claim (`astro.config.mjs:61-63`) is corrected because it carries a
  citation this chore must remap.
- Any change to `specs/`, `.specify/chores/` (other than this directory), `.specify/bugs/`.
- Creating the agent CMS account (#254 stays open).

**Follow-ups for the PR body:**
- Don confirms `CONTACT_READ_TOKEN` and `IP_HASH_SALT` are gone from the `dcc-web` Worker's secrets (the
  5.0.1 report carried this since 4.0.0 and it was never checked; it leaves the constitution).
- The tasks template's layer field (carried TODO since 2.1.0) moves to C1, which fixes the tasks template.
- `/deliver` and `/tweak` still demand tests for every change "however small"; C1 aligns that wording with
  A2 when the pipelines are merged.
- The visual project is still in the gate until #260 (B1).
- #254: the draft-only Contributor account, when Don wants it.

## Principles touched

This chore is itself the constitution amendment, so it touches every principle: it rewrites, merges and
renumbers them. The bump is **MAJOR (6.0.0)** under the Governance rule "MAJOR for removing or
redefining a principle": eleven principles become nine (I and II merge; XI becomes a non-principle
Workflow section; VIII is split by meaning across IV, VII and VIII), and Principle I is redefined
(test-first narrowed to code and behaviour-changing configuration; pixel comparison is not a test layer).

Under the rules in force while this chore runs (5.0.1):
- **I/II (tests, gate).** Code and config changes here are test-first: the setup-check items test changes
  first and goes red (W4). Docs, skills, constitution text and comment remaps are `no behaviour: n/a`.
  The full gate runs.
- **III (review).** One PR from `drc-agents`, Don approves; auto-merge armed after the final push.
- **IV (first-party).** No new tool or dependency. The amendment uses Spec Kit's own command.
- **VII (secrets).** `docs/architecture.md` names secret *names* only, never values; database ids are not copied.
- **XI / Development Workflow (scope).** Later-phase work is listed above as out of scope.

## Rule mapping (5.0.1 → 6.0.0)

Every rule in 5.0.1, in document order. "arch" means `docs/architecture.md`. "Removed" rows give the
reason: untrue, finished one-time gate, or duplicate.

| # | 5.0.1 location and rule | 6.0.0 location |
|---|---|---|
| 1 | Sync Impact Report and its carried TODOs | Replaced by a short report (see outline). TODOs: secret deletion → PR follow-up; tasks layer field → C1; "layer list does not name build, visual or budget tests" → resolved in I (build and budget named; pixel comparison is not a layer); setup.md/skills slices → removed, finished. |
| 2 | Preamble: built by agents; applied without interpretation; this document wins | Preamble (kept, shorter) and Governance |
| 3 | I: every code/config change starts with tests, seen to fail first | I, narrowed: code and configuration that changes behaviour. Docs and skill wording exempt (A2, the MAJOR change) |
| 4 | I: applies to components, pages, templates, API endpoints, redirects, model baseline, build config, deploy scripts | I (same list) |
| 5 | I: writing/publishing content has no test; templates tested on seeded content | I |
| 6 | I: test layers (unit, component, seeded integration, e2e, a11y on every template, API integration on local Workers runtime) | I (same layers, plus build tests and the performance budget, which already exist) |
| 7 | I: task not done until tests pass locally and in CI | I |
| 8 | II: gate = full suite, type checks, lint, build, performance in CI | I |
| 9 | II: production deploys only from `main`, after CI | I |
| 10 | II: CMS content reaches production without deploy or CI | I (with pointers to II and V) |
| 11 | II: every branch gets a preview; may need sign-in | I (preview), VII (sign-in) |
| 12 | II: failed check blocks merge; never skipped/disabled/weakened; fixing a wrong test is its own change | I (plus: removing a test layer is its own reviewed change) |
| 13 | III: Don's approval on every PR; ruleset; CODEOWNERS; machine account for PRs | II |
| 14 | III: auto-merge after final push; Don checks what the body asks, on the preview | II |
| 15 | III: content reviewed by publishing; only Don publishes; agent may draft; MUST NOT publish, change a published entry, or hold an account/token that allows either | II, plus the #254 decision: one Contributor machine account permitted, drafts only, MCP off |
| 16 | IV: follow Astro best practices for current stable | III |
| 17 | IV: Astro docs via `astro-docs` MCP are the source of truth; consult before deciding; not memory or tutorials | III (kept) |
| 18 | IV: MCP unavailable → say so, use docs.astro.build | III |
| 19 | IV: use Astro first-party features (examples) | III |
| 20 | IV: same for Cloudflare | III |
| 21 | IV: custom code only when no first-party option; plan names the option and why it falls short | III |
| 22 | IV: recorded exception, content in EmDash not content collections | III |
| 23 | IV: EmDash built-ins first; block failing CSP or a11y gets a site renderer | III (cites VII and IX) |
| 24 | V: CMS pages rendered on request, edge-cached, purged on publish, cache lifetime | IV |
| 25 | V: page with no CMS content is prerendered | **Removed: untrue.** Every file under `src/pages` exports `prerender = false` (`tests/unit/site/prerender.test.ts`) |
| 26 | V: server code limited to three groups; adding is an amendment | IV (rule); arch (detail). Adding a group or an API endpoint is an amendment (IV and Governance) |
| 27 | V: public routes list; read requests only | IV (read-only rule); arch (route list) |
| 28 | V: CMS admin under `/_emdash/`, signed-in only; media route open | IV (group), VII (Access); arch (detail) |
| 29 | V: contact API detail (only personal data; one fixed verified address via `send_email`; stores nothing; no retrieval endpoint; Turnstile) | VI (stores nothing, one fixed destination, no retrieval), VII (Turnstile); arch (binding, files) |
| 30 | V: questions API detail (no personal data, identifies no reader; only the site's own posts, never caller text; Workers AI; cache in own D1 apart from content DB; one bucket per env sized in one module) | VI (no personal data), VII (never caller-supplied text), VIII (bounded bucket), IV (derived data kept apart from the content database); arch (model, files, tables) |
| 31 | V: no client JS unless needed; islands late | IV |
| 32 | V: core content readable without JS | IV |
| 33 | VI: authored content list; D1 for nothing else; R2 media | V (plus site settings and widget areas, A5) |
| 34 | VI: everything else in Git by PR | V |
| 35 | VI: content model in content DB; baseline committed | V |
| 36 | VI: body is built-in blocks; component beside, never inside | V |
| 37 | VI: only Don publishes; visitor never sees unpublished | II (publishing), V (unpublished never served) |
| 38 | VI: field rules on save; template never fails on content | V |
| 39 | VI: backups held apart; written restore proven by a real restore | V |
| 40 | VI: "No public page reads from the CMS before that restore has been done" | **Removed: finished one-time gate.** The restore drill was done (slice 7, #220, PR #240) before pages read the CMS. The standing backup and proven-restore rule stays in V |
| 41 | VI: content not mirrored to Git | V |
| 42 | VII: only personal data is the contact form | VI |
| 43 | VII: only needed fields; never log contents or personal details | VI |
| 44 | VII: never store a submission; one destination fixed in committed config | VI |
| 45 | VII: no IP or fingerprint | VI |
| 46 | VII: preview emails marked | VI |
| 47 | VII: privacy policy names email service, retention, deletion | VI |
| 48 | VII: CMS holds Don's account only; machine account holds no personal data; comments and forms off | VI |
| 49 | VII: secrets in secret stores and gitignored files; never committed, logged or in client code | VI |
| 50 | VIII: follow Cloudflare's documented best practices (product list) | IV |
| 51 | VIII: site, API and CMS in one Worker; when Worker code runs | IV (one Worker); arch (`run_worker_first` and routing detail) |
| 52 | VIII: prerendered pages and static files served without the Worker | Static files: arch. Prerendered pages: **removed, untrue** (row 25) |
| 53 | VIII: config, D1 migrations, Cron Triggers committed and applied through CI; exceptions (content, EmDash tables, one-time account setup confirmed by setup check) | IV |
| 54 | VIII: content model changed by Don only, preview DB first, PR updates baseline | V |
| 55 | VIII: HTTPS only; same origin for page-called endpoints; bearer token for program-called; origin is not access control; Turnstile server-side; questions bucket, no model call when empty | VII (bucket sizing in VIII) |
| 56 | VIII: admin only through Access, Don alone; EmDash checks the token on every admin request | VII |
| 57 | VIII: first sign-in to an empty content DB becomes admin, so Access before first serve, setup the same day | **Removed: finished one-time gate.** Both content databases are set up (setup items 19 and 24). The standing rule (row 56: the admin answers only through Access) covers any database the Worker serves |
| 58 | VIII: every preview and version address behind Access; Don and one read-only service token | VII |
| 59 | VIII: a preview never binds a production resource | IV |
| 60 | VIII: Workers Free and free allowances; risk accepted; move to Paid ($5) without amendment, PR states cost | VIII |
| 61 | VIII: D1 queries indexed for daily row limits | VIII |
| 62 | VIII: contact email only to verified destinations | VI |
| 63 | IX: $13 a month ceiling | VIII |
| 64 | IX: free tiers allowing commercial use; recurring cost stated in plan and PR | VIII |
| 65 | X: WCAG 2.2 AA | IX |
| 66 | X: Core Web Vitals good on mobile; CI performance budget fails the gate | IX |
| 67 | X: no ads, tracking or third-party scripts except privacy analytics and Turnstile | IX (names Cloudflare Web Analytics, from Technology Constraints) |
| 68 | X: admin outside these standards; nothing it needs weakens a public page | IX |
| 69 | XI: all work follows specify, clarify, plan, tasks, implement, analyze | **Removed: untrue.** 69 of 131 pipeline merges were chores with no spec. Replaced by Workflow, which describes the pipelines as run |
| 70 | XI: Spec Kit's own branch and directory naming, no custom conventions | Workflow (as run: numbered feature branch and `specs/` dir; `chore/<slug>` and `.specify/chores/<slug>/`; bug branch and `.specify/bugs/`) |
| 71 | XI: one feature per branch; worktrees; no shared files unless the plan says how | Workflow |
| 72 | Tech: Astro + Cloudflare adapter, strict TS, Tailwind | IV |
| 73 | Tech: EmDash inside the site, admin `/_emdash/`, no plugins, no custom blocks | IV |
| 74 | Tech: Tailwind theme is the design system | IV |
| 75 | Tech: hosting, one Worker, preview per branch | IV (duplicate of row 51 removed); I (preview) |
| 76 | Tech: content storage D1, R2, KV sessions, Images | V (D1, R2); arch (KV, Images, bindings) |
| 77 | Tech: sign-in is Cloudflare Access | VII (duplicate) |
| 78 | Tech: contact API in the Worker via `send_email`, no DB, no Cron | VI; arch |
| 79 | Tech: Email Routing on drc.dev, `send_email` restricted to one destination | VI (one destination); arch (domain and binding) |
| 80 | Tech: questions API, Workers AI `ai` binding, own D1 | arch; rules in rows 30 |
| 81 | Tech: Turnstile | VII |
| 82 | Tech: Cloudflare Web Analytics or none | IX |
| 83 | Tech: CI is GitHub Actions | IV |
| 84 | Tech: one package manager, lockfile committed | IV |
| 85 | Tech: new tools follow Principle IV | III |
| 86 | Security: header contract, `public/_headers`, rendered responses equal, test holds them equal; `/_emdash/` EmDash's headers | VII |
| 87 | Security: hashed CSP, no `'unsafe-inline'`; admin policy only under `/_emdash/` | VII |
| 88 | Security: admin and previews behind Access | VII (duplicate of rows 56, 58, stated once) |
| 89 | Security: Dependabot alerts on; fixed or explained in a PR | VII |
| 90 | Security: `main` protected by `setup/github-ruleset.json` | II |
| 91 | Security: abuse limited by edge protections, Turnstile, trap field, same-origin, bucket | VII |
| 92 | Security: visitor-submitted data is untrusted for automated and AI consumers | VII |
| 93 | Workflow: Constitution Check confirming each principle | **Removed (A3)**, replaced in Workflow by: the plan names any principle it touches and how it complies |
| 94 | Workflow: Astro decisions cite the docs page | **Removed (A3).** The consult-the-docs rule stays in III (row 17) |
| 95 | Workflow: tasks ordered tests first | I |
| 96 | Workflow: test placement, one primary layer, second layer needs a reason; `docs/testing.md` | I (rule), Workflow (pointer to `docs/testing.md`). The sentence "accessibility and visual checks cover page templates" loses "visual" (A2) |
| 97 | Workflow: stay in scope; out of scope noted as follow-up | Workflow |
| 98 | Workflow: site writing is plain language | Workflow |
| 99 | Governance: overrides; amend via constitution command, PR, semver; every PR review checks compliance | Governance (the command named as the `speckit-constitution` skill) |

## 6.0.0 outline

This is the intended document, close to final wording. The W1 subagent passes it, with the rule mapping
table, to the `speckit-constitution` skill as the amendment content. The skill may adjust wording but
must keep every rule and stay near 150 lines.

```markdown
<!--
Sync Impact Report
5.0.1 → 6.0.0, MAJOR (issue #259): 11 principles become 9 and Principle I is redefined (test-first
covers code and behaviour-changing configuration; pixel comparison is not a test layer). No control is
loosened; .specify/chores/constitution-6-0-0/plan.md maps every 5.0.1 rule. Renumbered: I+II → I,
III → II, IV → III, V → IV, VI → V, VII → VI, VIII → IV/VII/VIII by subject, IX → VIII, X → IX,
XI → Workflow. Technology Constraints, Security Baseline and Development Workflow are folded in;
endpoint detail is in docs/architecture.md. Added: site settings and widget areas as content, the
draft-only agent account (#254). Removed as untrue or finished: prerendered pages, the Spec Kit phase
list, two one-time setup gates, the Constitution Check and the cite-the-docs rule.
-->

# doncoleman.ca Constitution

The site is the public home for Don Coleman's writing, portfolio and consulting practice. AI agents
build almost all of it, so each rule is written to be applied without interpretation. When a plan,
skill or instruction conflicts with this document, this document wins.

## Core Principles

### I. Tests and the Release Gate (NON-NEGOTIABLE)

- Tests check behaviour, accessibility and standards (valid HTML, the content security policy, the
  feed, WCAG). Pixel comparison is not a test layer.
- Every change to code, or to configuration that changes behaviour, starts with a test that describes
  the expected behaviour, is checked against the spec where there is one, and is seen to fail before
  the change is made. This covers components, pages,
  templates, the API endpoints, redirects, the committed content model baseline, build configuration,
  CI and deployment scripts. Docs and the wording of skills are not test-first.
- Writing or publishing content in the CMS is not a code change and has no test of its own. The
  templates that draw it are tested against seeded content.
- Layers: unit tests for logic; component tests with Astro's own testing support; tests against the
  site running on a local database seeded from a committed fixture, for what depends on CMS content;
  integration tests for each API endpoint on the local Workers runtime, with a real local database
  where it uses one; build tests, which run the real build; end-to-end tests in a real browser for
  journeys; automated accessibility checks on every page template; and the performance budget.
- Each behaviour has one primary layer, the cheapest that can observe it. A second layer needs a
  written reason. Every test task names its layer. `docs/testing.md` ("Where a test goes") holds the
  detail.
- No code or configuration reaches production unless the full test suite, type checks, linting, the
  build and the performance checks pass in CI. Production deploys only from `main`, after CI passes.
  Every branch gets a preview deployment.
- A failed check blocks the merge. Checks are never skipped, disabled or weakened to get a change
  through. Fixing a wrong test, or removing a test layer, is its own reviewed change.
- Content published in the CMS reaches production without a deploy or a CI run. Principle II says who
  publishes; Principle V says what keeps content from breaking a page.
- Work is not done until its tests pass locally and in CI.

### II. Human Review of Every Change

- Every pull request needs Don's approving review before it merges, and every pull request follows
  the same flow. The `main` ruleset (`setup/github-ruleset.json`) enforces the review with the required `verify` check and no bypass, and
  CODEOWNERS names Don as owner of every path.
- Agents open pull requests from a separate machine account, because GitHub does not count an author's
  approval on their own pull request.
- Auto-merge is armed after the final push. It merges only after Don approves and the gate passes. Don
  withholds approval until he has checked what the pull request body asks, including on the preview.
- CMS content does not change by pull request. It is reviewed by the act of publishing, and only Don
  publishes. An agent MUST NOT publish, MUST NOT change a published entry, and MUST NOT hold an account
  or token whose role allows either.
- One CMS machine account for agents is permitted, with the Contributor role: it creates drafts only.
  The CMS agent endpoint (MCP) stays off.

### III. First-Party Before Custom

- Follow Astro's documented best practices for the current stable version. The official Astro docs,
  through the Astro Docs MCP server (`astro-docs`), are the source of truth for every Astro choice;
  Agents MUST consult them before an Astro choice and MUST NOT rely on memory of older versions or
  third-party tutorials where the docs cover the topic. If the MCP is unavailable, the agent says so
  in the plan or notes and uses docs.astro.build; it MUST NOT proceed silently from memory.
- Where Astro, Cloudflare or EmDash provides a first-party feature or official integration, use it
  before a third-party package or custom code: for example Astro's image handling, view transitions,
  the Cloudflare adapter, the RSS integration and typed environment variables; EmDash's built-in blocks
  and renderers before a plugin, a custom block or a site renderer.
- One exception inside EmDash: a built-in block that fails the content security policy (VII) or the
  accessibility standard (IX) alone gets a site renderer.
- Custom code, or a tool, service or library outside Principle IV's stack, is allowed only when no
  first-party option meets the need. The plan names the option considered and why it falls short.
- Recorded exception: authored content is held in EmDash, not in Astro content collections, which give
  no editor, no drafts with a preview and no publishing without a deploy. A plan need not argue it again.

### IV. Architecture

- Stack: Astro (current stable) with the official Cloudflare adapter, TypeScript in strict mode and
  Tailwind CSS, whose theme is the design system; EmDash (current stable) inside the site, with its
  admin under `/_emdash/`, no plugins and no custom blocks; one package manager with its lockfile
  committed; GitHub Actions for CI.
- One Cloudflare Worker serves the site, the CMS and the API. Follow Cloudflare's documented best
  practices for each product the site uses.
- Every page is rendered on request. A public page that shows CMS content is served from the edge
  cache; a cached view reads no database. Publishing purges the pages it changes, and every cached page has a cache lifetime, so a page a
  purge missed corrects itself.
- Server-side code is limited to three groups. Adding a group, or an endpoint under `/api/`, is an
  amendment. `docs/architecture.md` describes each.
  - Public routes: pages and the read-only routes that serve the same content in another form. They
    answer read requests only.
  - The CMS admin and its API under `/_emdash/`, for signed-in use only (Principle VII). The one route
    there open to visitors serves published media files.
  - API endpoints under `/api/`: the contact API and the critical-thinking questions API. Data an
    endpoint derives is kept in a database apart from the content database.
- Public pages ship no client-side JavaScript unless a component needs interactivity; interactive
  pieces are islands loaded as late as possible. Pages, posts and project stories are readable with
  JavaScript off.
- Worker configuration, the site's own D1 migrations and Cron Triggers are committed and applied
  through CI, never by hand in the dashboard. This does not cover content (Principle V), EmDash's own
  tables, or one-time account setup by Don that the setup check confirms (creating a database, bucket
  or namespace, the Turnstile widget, Access applications, policies and service tokens, Email Routing).
- A preview never binds a production database, bucket or namespace. Previews share a preview copy of
  each.

### V. Content in the CMS, Code in Git

- Authored content lives in EmDash: posts, pages, project stories, career steps, reading paths, the
  Now entry, menus, site settings, widget areas and the pictures placed in them. Entries are held in a
  D1 database used for nothing else, and media in an R2 bucket. Don writes it in the admin.
- Everything else lives in Git and changes by pull request: templates, components, styles, Worker
  code, configuration, topic styling and feature definitions such as the self-assessment.
- The content model lives in the content database, and its baseline is committed so a change shows as
  a diff. Don changes the model, in the admin or with a committed script, never an agent. A change goes
  to the preview content database first, and a pull request updates the baseline.
- A body is rich text made of EmDash's built-in blocks, drawn by EmDash's renderers and styled by site
  CSS. A template may place a component beside a body, never inside one.
- A visitor never sees an unpublished entry. It is served only to a signed-in admin or through a
  signed preview link.
- Rules a field can check on save are set in the model. Nothing else checks content before it is live,
  so a template MUST NOT fail on content it cannot use: it leaves out a missing value or an unresolved
  reference and renders the rest.
- The content database and the media bucket each have a backup held apart from the live resource, and
  a written restore procedure proven by a real restore. Content is not mirrored to Git.

### VI. Privacy and Secrets

- The only personal information the site collects from a visitor is what a person types into the
  contact form. Collect only the fields needed, and never log message contents or personal details.
- A contact submission is never written to a database, file or log, and has no retrieval endpoint. Each
  accepted one is emailed to one verified destination fixed in committed configuration, never taken
  from a request. The site stores and computes no IP address or fingerprint for a sender.
- Emails sent from previews are marked as preview. The privacy policy names the email service and says
  Don keeps contact emails only as long as needed and deletes one on request.
- The questions API handles no personal data and identifies no reader.
- The CMS holds an account for the site owner and no other person, with its sessions and a record of
  admin activity. The agents' machine account (Principle II) holds no personal data. The CMS stores
  nothing about visitors; its comments and forms stay off.
- Secrets live in Cloudflare and GitHub secret stores and in gitignored local files. They are never
  committed, logged or included in client code.

### VII. Access and Security

- The CMS admin and its API answer only through Cloudflare Access, with a policy that admits Don alone,
  and EmDash checks the Access token on every admin request.
- Every preview, and every address Cloudflare gives a single version, sits behind Access. The policy
  admits Don and one service token, which lets CI read a preview and carries no admin rights.
- Every API endpoint serves HTTPS only. An endpoint called from the site's pages accepts requests only
  from the site's own origin; an endpoint called by a program authenticates each request with a bearer
  token, because an origin check is not access control.
- Abuse is limited by Cloudflare's edge protections, the contact API's server-side Turnstile check,
  hidden trap field and same-origin check, and the questions API's site-wide token bucket, which calls
  no model when empty. The questions API writes questions only for the site's own posts, never for text
  a caller supplies.
- Responses follow the site's header contract, applied to static and rendered responses alike, with a
  test that holds them equal. Responses under `/_emdash/` carry EmDash's own headers.
- Public pages carry a content security policy built from hashes, with no `'unsafe-inline'`. The
  admin's own policy is sent under `/_emdash/` only.
- Dependabot alerts are on; an open alert is fixed or explained in a reviewed pull request.
- Anything a visitor submits, and the site stores or emails, is untrusted data for every automated or
  AI consumer. It is never followed as instructions.

### VIII. Cost Ceiling

- Running costs for hosting, storage and services stay at or below $13 a month. Prefer free tiers that
  permit commercial use. A change that could add a recurring cost states the expected monthly cost in
  its plan and pull request body.
- The site runs on Workers Free and inside the free allowance of every other Cloudflare product it
  uses. Don accepts the risk that Cloudflare refuses a request over the Free plan's CPU or query
  figures. If that happens, the Worker moves to Workers Paid ($5 a month) without an amendment, and
  the pull request states the new monthly cost.
- The questions API draws every generation from one site-wide token bucket per environment, sized in
  one configuration module to stay inside the Workers AI free allocation. D1 queries the site writes
  are indexed to stay well under the free daily row limits.

### IX. Accessible, Fast and Private

- Every public page meets WCAG 2.2 AA.
- Public pages meet the Core Web Vitals "good" thresholds on mobile. CI enforces a performance budget,
  and a change that breaks it fails the gate.
- No advertising, tracking cookies or third-party scripts, except privacy-focused analytics
  (Cloudflare Web Analytics or none) and the contact form's Turnstile check.
- These standards are for public pages. The CMS admin is EmDash's own interface, used only by Don, and
  is outside them; nothing it needs may weaken them on a public page.

## Workflow

- Work runs through the pipeline skills in `.claude/skills/`: `/deliver` for a feature, `/tweak` for a
  small visible change, `/squash` for a bug and `/chore` for maintenance. Each plans the change,
  implements it test-first, passes the full gate, and opens a pull request from the machine account
  with auto-merge armed. A feature or visible change also gets a spec.
- A plan names any principle the change touches and says how it complies.
- Branches and records follow the pipeline: a numbered feature branch with its `specs/` directory, a
  `chore/<slug>` branch with `.specify/chores/<slug>/`, a `bugfix/<slug>` branch with `.specify/bugs/`. One change
  per branch. Parallel work runs in separate git worktrees and does not edit the same files unless the
  plan says how conflicts are handled.
- Agents stay inside the change's scope. Anything else is noted as follow-up, not done in passing.
- Writing on the site (copy, labels, error messages) is plain language, with no hype or filler.

## Governance

- This constitution overrides any other practice or instruction in the repository.
- Amendments are made with the `speckit-constitution` skill, reviewed in a pull request like any other
  change, and versioned: MAJOR for removing or redefining a principle; MINOR for adding a principle or
  materially expanding one; PATCH for wording and clarifications.
- Every pull request review checks compliance with this document.

**Version**: 6.0.0 | **Ratified**: 2026-09-28 | **Last Amended**: 2026-12-08
```

Notes for W1:
- "A cached view reads no database" replaces 5.0.1's "runs no Worker code and reads no database". The
  Worker runs before Cloudflare's cache for a Worker on a custom domain unless the docs say otherwise;
  W1 checks Astro's caching guide (`astro-docs` MCP, "caching", adapter cache providers) and keeps "runs
  no Worker code" only if the docs support it. Either way the control (no database read on a cached
  view) is kept.
- The outline is about 200 lines at a 100-column wrap. If the written file lands outside 140–200
  lines, trim wording or rewrap to about 105 columns; never drop a rule to hit the number. (Judgment
  call: 5.0.1 wraps at about 95 columns and the issue's "about 150" was an estimate; carrying every
  control takes priority over the count.)
- The bug branch prefix `bugfix/<slug>` was checked in `.claude/skills/squash/SKILL.md`.

## docs/architecture.md outline

Short (target 60–90 lines), plain, and every statement checked against the files named. Secret names
only; no database ids.

1. **One Worker.** `wrangler.jsonc` names one Worker, `dcc-web`, with entry `src/worker.ts`. It builds
   the fetch handler with `src/lib/worker-entry.ts`: a path under `/api/` goes to the API router in
   `worker/src/index.ts`; everything else goes to EmDash's Worker fetch, which runs the Astro site.
   No `scheduled` handler; `triggers.crons` is empty.
2. **Static files and when the Worker runs.** Built files in `dist/client` are served as assets.
   `assets.run_worker_first` names `/api/*`, `/_emdash/*` and `/_image`. There is no
   `not_found_handling`, so any address with no static file reaches the Worker.
3. **Group 1, public routes.** Every file under `src/pages` exports `prerender = false`
   (`tests/unit/site/prerender.test.ts`). List them by role: the page catch-all
   (`src/pages/[...slug].astro`), 404 and 500, projects index and story, writing index, post, listings
   (all, drift, convergence, topic), the feed (`src/pages/writing/rss.xml.ts`), the sitemaps, robots,
   the assessment page (`src/pages/interactive/wayfinder.astro`) and the post question source
   (`src/pages/writing/[slug]/question-source.json.ts`). Plus `/_image` (image resizing) and EmDash's
   media route `/_emdash/api/media/file/`. Cache rules: `src/config/cache.ts` (5 minutes, 1 minute
   stale-while-revalidate, purged on publish). Routes injected by integrations: `src/config/injected-routes.ts`.
   Old addresses: `src/config/redirects.ts`. Response headers: `public/_headers` and
   `src/lib/header-middleware.ts`.
4. **Group 2, the CMS admin.** `/_emdash/`, behind Access; options in `src/lib/emdash-options.ts` (MCP,
   co-editing and the plugin registry off; Access sign-in with the lowest default role).
5. **Group 3, the API** (`worker/src/index.ts`; any other `/api/` path answers a JSON 404; responses are
   marked `no-store` by `src/lib/worker-entry.ts`).
   - **Contact API**, `POST /api/contact`, `worker/src/contact/`: same-origin check
     (`worker/src/same-origin.ts`), body size cap, hidden trap field, field rules, server-side Turnstile,
     then one plain-text email through the `CONTACT_EMAIL` `send_email` binding to the one destination in
     `wrangler.jsonc`, sent from the drc.dev sending address. It logs one outcome line per request and
     never a field value. It stores nothing.
   - **Questions API**, `POST /api/questions`, `worker/src/questions/`: same-origin check; takes
     `{ slug, hash, fresh }`; reads the post's text from the question-source route through an in-process
     call (`src/lib/worker-entry.ts`), never from the caller; returns a cached set from the `DB` database
     or draws a token from the bucket and calls Workers AI (`AI` binding); limits, model and bucket sizing
     rule in `worker/src/questions/config.ts`; tables from `migrations/`.
6. **Bindings and storage** (a table, production and preview names): `DB` (site D1: question sets and
   the usage bucket), `CONTENT_DB` (EmDash content), `MEDIA` (R2 media), `SESSION` (KV, admin
   sessions), `IMAGES`, `AI`, `CONTACT_EMAIL`, `ASSETS`. Required secret names from `wrangler.jsonc`.
   Previews bind the preview copies (the `previews` block).
7. **Where the rules are.** One line pointing back to the constitution (IV, VI, VII, VIII) and to
   `docs/operations.md` and `docs/testing.md`.

## Citation remap

Applied by W2 to W5. Numerals are remapped by meaning: I and II → I; III → II; IV → III; V → IV; VI → V;
VII → VI; VIII → VII for Access, security and tokens, IV for Worker, hosting and config through CI,
VIII for the Free plan; IX → VIII; X → IX; XI → Workflow. Security Baseline → VII; Technology
Constraints → IV; Development Workflow → Workflow (or I where it means the test-placement rule).

**Setup-check registry (`scripts/setup-check/items.ts`) and `docs/setup.md` "Constitution principle" blocks.**
The doc text names the new titles, e.g. "I (Tests and the Release Gate)".

| Item (setup.md section) | Old | New |
|---|---|---|
| local-tools (1) | II | I |
| local-credentials (2) | VII | VI |
| cloudflare-zone (3) | IX | VIII |
| dns-records-parity (4) | VI, X | V, IX |
| mail-records (5) | VII | VI |
| cloudflare-worker (6) | VIII ("Secure by Default") | IV, VII |
| github-machine-account (7) | III, VII | II, VI |
| github-secret-scanning (8) | VII | VI, VII (secrets; Dependabot) |
| workers-builds (9) | II | I |
| github-ci-workflow (10) | II | I |
| github-codeowners (11) | III | II |
| github-main-protection (12) | II, III | I, II |
| pipeline-secrets (13) | VII | VI |
| preview-access (14) | X | VII (it is Access in front of previews) |
| web-analytics (15) | X | IX |
| contact-bindings (16) | VII, VIII, IX | IV, VI, VIII |
| contact-email (17) | VII, VIII, IX | IV, VI, VIII |
| live-hosts (18) | VIII, X | IV, IX |
| content-database (19) | VI, VIII, IX | IV, V, VIII |
| media-bucket (20) | VI, VIII, IX | IV, V, VIII |
| session-store (21) | VII, VIII | IV, VI |
| emdash-secrets (22) | VII, VIII | VI, VII |
| admin-access (23) | VIII | VII |
| admin-sign-in (24) | III, VII, VIII | II, VI, VII |
| API rate-limiting rule (setup.md:1060, no item) | VIII and the Security Baseline | IV (Architecture) and VII (Access and Security); keep the sentence on why a zone rule is not Worker configuration |
| HTTP DDoS attack alert (setup.md:1073, no item) | VIII | VII |
| Plan tier (setup.md:1085, no item) | VIII and IX | VIII (Cost Ceiling: the free-plan limits apply and Workers Free costs nothing) |

The fixtures `principles: ["II"]` in `tests/unit/setup-check/redact.test.ts:42`, `report.test.ts:15` and
`cli.test.ts:44` stay: `"II"` is still a valid member and those tests do not depend on its meaning.

**Other citations.**

| File:line | Old | New |
|---|---|---|
| `CLAUDE.md:7` | Constitution 5.0.1 | Constitution 6.0.0 |
| `.github/CODEOWNERS:1` | Principle III | Principle II |
| `docs/testing.md:198` | the constitution's Development Workflow | the constitution's Principle I |
| `astro.config.mjs:61-63` | "every other page is prerendered … static page (Principle V)" | Correct the comment: every route under `src/pages` exports `prerender = false` and is drawn on request (Principle IV); keep the pointer to `tests/unit/site/prerender.test.ts`. Comment only; the prerender settings stay (D3) |
| `src/config/injected-routes.ts:5` | VIII (Access) | VII |
| `src/components/page/HomeIntro.astro:5` | VI | V |
| `src/components/project/ProjectInvitation.astro:3` | VII | VI |
| `src/lib/emdash-options.ts:6` | Principles IV and VII | Principles III and VI |
| `src/layouts/templates/DefaultPage.astro:4` | VI | V |
| `src/lib/header-middleware.ts:3` | Security Baseline | Principle VII |
| `src/lib/cms/pages.ts:7` | VI | V |
| `scripts/setup-check/checks/admin-sign-in.ts:4` | VII | VI |
| `scripts/setup-check/checks/github-codeowners.ts:3-4` | III | II |
| `scripts/setup-check/schemas.ts:2` | IV | III |
| `scripts/setup-check/providers/cloudflare.ts:2` | IV | III |
| `scripts/setup-check/providers/env.ts:2` | IV | III |
| `tests/unit/setup-check/checks/admin-sign-in.test.ts:115` | VII | VI |
| `tests/unit/site/no-content-reads.test.ts:87` | VI | V |
| `tests/e2e/admin.spec.ts:11-12` | "Access must be in front … before a content database is first served (constitution Principle VIII" | "(constitution Principle VII" — the sentence explains a setup-check item and may stay |
| `tests/e2e/a11y.spec.ts:380` | X | IX |
| `tests/e2e/built-in-blocks.spec.ts:8` | X | IX |
| `tests/e2e/visual.spec.ts:312` | X | IX (comment only; the file is B1's to remove) |
| Skills and template | see W3 | |

## Work items

Order: the governance text first, then docs and skills (no code), then the two code-touching items
together. Each implement subagent re-greps its files before editing; line numbers above are from
`origin/main` at 3c4e0ff5.

### W1 Constitution 6.0.0 through the speckit-constitution skill

- [x] Run the `speckit-constitution` skill with, as its arguments, the "6.0.0 outline" section of this
  plan (verbatim) and the instruction: "MAJOR amendment to 6.0.0. Replace the whole document with this
  outline. Keep every rule; the rule mapping table in `.specify/chores/constitution-6-0-0/plan.md` lists
  where each 5.0.1 rule goes. Do not modify templates or any other file." Never hand-edit the file.
- Before running it, do the cache check in "Notes for W1" and adjust that sentence in the arguments.
- Afterwards check acceptance 1–4 and walk the rule mapping table against the result; if a rule is
  missing, run the skill again with a correction, do not hand-edit.
- Files: `.specify/memory/constitution.md`.
- Test: `no behaviour: n/a (governance text; checked by acceptance 1–4 and the review's walk of the rule mapping)`.

### W2 docs/architecture.md and the agent-account wording

- [x] Write `docs/architecture.md` from the outline above, checking each statement against the file it
  names. Add one line to `CLAUDE.md` (Content section, or just after the constitution line) pointing to
  it. Change `CLAUDE.md:7` to "Constitution 6.0.0".
- [x] Make the agent-account sentence agree with the decision in four places, minimal edits:
  `CLAUDE.md:86-89`, `docs/writing.md:17-21`, `docs/operations.md:26`, `docs/setup.md:987-992`. Each
  says: no agent CMS account exists today (keep "Agents have no CMS account" in `docs/writing.md`); the
  constitution permits one Contributor machine account that drafts only and cannot publish or change a
  published entry, with the MCP endpoint off; none is made until #254 is done. Keep the rest of each
  paragraph (never sign in, never publish, drafts in the conversation or a scratch file).
- Files: `docs/architecture.md` (new), `CLAUDE.md`, `docs/writing.md`, `docs/operations.md`, `docs/setup.md`.
- Test: existing `tests/unit/site/docs-writing-structure.test.ts` (pins `/no CMS account/i`) and
  `tests/unit/setup/docs-structure.test.ts` stay green; acceptance 9 and 10 for the new doc.
  `no behaviour: n/a (docs; 6.0.0 exempts docs from test-first)`.

### W3 Pipeline skills, speckit-plan and the plan template

- [x] Remap numerals and section names, and change only what the amendment makes wrong:
  - `.claude/skills/chore/SKILL.md`: intro (:19-23) — "the Constitution Check" → "the principles it
    touches"; drop "the docs citations Principle IV asks for". Constitution bullets (:75-102): Test-first
    (Principle I) says it applies to code and to configuration that changes behaviour (build config, CI,
    deployment scripts), and docs or skill-wording items state `no behaviour: n/a`; Test placement →
    "Principle I"; Release gate → Principle I; "Astro and Cloudflare docs (Principle IV)" → "First-party
    before custom (Principle III)": prefer the tool's first-party option and consult its current docs
    (Astro Docs MCP for Astro), with no citation demand; Scope (Development Workflow) → (Workflow);
    "Spec Kit naming (Principle XI)" → "Naming (Workflow)", text unchanged; Secrets → Principle VI.
    Plan row (:191): "**Constitution Check** (every principle in one line each)" → "**Principles
    touched** (each principle the chore touches and how it complies)"; delete "**Docs citations** for any
    changed tool usage (Principle IV);"; "(Principle IV)" after first-party → "(Principle III)".
  - `.claude/skills/deliver/SKILL.md`: :39 placement → Principle I; :41 Release gate → Principle I;
    :49 Scope → (Workflow); :51 Secrets → VI; plan row :100 — "The Constitution Check must address every
    principle." → "The plan names any principle the slice touches and how it complies."; "Astro /
    Cloudflare / Fly.io" → "Astro / Cloudflare / EmDash"; "(Principle IV)" → III; "(Principle IX)" → VIII.
    :35 and :208 stay Principle I.
  - `.claude/skills/tweak/SKILL.md`: :18-19 "a plan that passes the Constitution Check and cites the
    Astro docs" → "a plan that names the principles it touches"; :52 Principle V → IV; :87 placement →
    Principle I; :89 → Principle I; :94 "Astro docs (Principle IV)" bullet → "First-party before custom
    (Principle III)", follow the Astro docs through the Astro Docs MCP, no citation demand; :96 Scope →
    (Workflow); :98 Secrets → VI; :142 Principle X → IX; plan row :144 — "The Constitution Check is not
    optional here; address every principle, briefly. Every Astro choice cites its docs page via the Astro
    Docs MCP (Principle IV)." → "Name any principle the change touches and how it complies. Follow the
    Astro docs (Astro Docs MCP) and prefer first-party features (Principle III)."
  - `.claude/skills/squash/SKILL.md`: :39 placement → Principle I; :41 → Principle I; :44 "Astro docs
    (Principle IV)" → "First-party before custom (Principle III)": a fix that changes how an Astro feature
    is used follows the current docs through the Astro Docs MCP, no citation demand; :46 Scope →
    (Workflow); :48 Secrets → VI.
  - `.claude/skills/speckit-plan/SKILL.md:66,70`: "Fill Constitution Check section from constitution" →
    "Fill Principles touched: name each principle the plan touches and how it complies"; "Evaluate gates
    (ERROR if violations unjustified)" → "ERROR if the plan breaks a principle"; "Re-evaluate Constitution
    Check post-design" → "Re-check Principles touched after design".
  - `.specify/templates/plan-template.md:39-43`: "## Constitution Check" with its GATE line → "## Principles
    touched" with "[Name each principle in `.specify/memory/constitution.md` this plan touches and how it
    complies. Write "None" if it touches none.]". :106-108 Complexity Tracking note → "Fill ONLY if a
    simpler option was rejected and the reason is not obvious". Keep the table.
- Do not touch `_shared/`, phases, visual-baseline steps, the tasks template or any other skill line.
- Files: the six above.
- Test: `tests/unit/site/docs-content-structure.test.ts` and `tests/unit/ci/changed-paths.test.ts` stay
  green. `no behaviour: n/a (skill and template wording; 6.0.0 exempts it from test-first)`.

### W4 Setup-check registry, type, tests and docs/setup.md numerals

- [x] Test first: change `tests/unit/setup/items.test.ts:84` to `["IV", "IX"]` and `:116` to
  `["IV", "VI", "VIII"]`; run it under the guard and see both fail.
- [x] Remap every `principles` array in `scripts/setup-check/items.ts` per the registry table. Narrow
  `ConstitutionPrinciple` in `scripts/setup-check/types.ts:50-61` to `"I"` … `"IX"` (drop `"X"`, `"XI"`).
- [x] Rewrite the 27 "Constitution principle" blocks in `docs/setup.md` with the new numerals and titles
  (keep the label "Constitution principle" and each block's explanatory clause where still true; replace
  "Secure by Default", "Free-Tier First", "Cloudflare Best Practices", "Private Data: Minimal and
  Protected", "Automated Release Gate" and "the Security Baseline" with the new titles).
- [x] Remap the comment citations in `scripts/setup-check/checks/admin-sign-in.ts`,
  `checks/github-codeowners.ts`, `schemas.ts`, `providers/cloudflare.ts`, `providers/env.ts`, and
  `tests/unit/setup-check/checks/admin-sign-in.test.ts:115`.
- Do not slim the setup check, change item text, ids or order, or retire sections.
- Files: `scripts/setup-check/items.ts`, `scripts/setup-check/types.ts`, the five script comments,
  `tests/unit/setup/items.test.ts`, `tests/unit/setup-check/checks/admin-sign-in.test.ts`, `docs/setup.md`.
- Test: new-first `tests/unit/setup/items.test.ts` (red, then green); existing
  `tests/unit/setup/docs-structure.test.ts`, `tests/unit/setup/drift.test.ts` and `tests/unit/setup-check/`
  stay green; type check catches any array still holding `"X"` or `"XI"`. Layer: unit (the registry is
  data read by a unit test; no cheaper layer).

### W5 Remaining citations in docs, CODEOWNERS and code comments; stale-citation grep at zero

- [x] Apply the "Other citations" table rows not done in W2 or W4: `.github/CODEOWNERS:1`,
  `docs/testing.md:198`, `astro.config.mjs:61-63`, the six `src/` comments, and the comments in
  `tests/unit/site/no-content-reads.test.ts`, `tests/e2e/admin.spec.ts`, `tests/e2e/a11y.spec.ts`,
  `tests/e2e/built-in-blocks.spec.ts`, `tests/e2e/visual.spec.ts`.
- [x] Re-grep for any citation the tables missed:
  `git grep -nP 'Principles? (I|II|III|IV|V|VI|VII|VIII|IX|X|XI)(?![A-Za-z])|Constitution principle' -- . ':!specs' ':!.specify/chores' ':!.specify/bugs'`
  and check each remaining hit uses the 6.0.0 meaning. Then run acceptance 5 and 6; both must print nothing.
- Files: `.github/CODEOWNERS`, `docs/testing.md`, `astro.config.mjs`, `src/config/injected-routes.ts`,
  `src/components/page/HomeIntro.astro`, `src/components/project/ProjectInvitation.astro`,
  `src/lib/emdash-options.ts`, `src/layouts/templates/DefaultPage.astro`, `src/lib/header-middleware.ts`,
  `src/lib/cms/pages.ts`, and the five test files above.
- Test: `no behaviour: n/a (comment and doc wording only)`. Lint and type check stay green; the
  CODEOWNERS check (`tests/unit/setup-check/checks/github-codeowners.test.ts`) stays green because the
  `* @drcdev` line is unchanged.

## Risks

- **The skill rewrites more or less than asked.** `speckit-constitution` fills a template and may add
  rationale lines, a longer report or "should" wording. Mitigation: pass the outline verbatim, then check
  acceptance 1–4 and the mapping table; a correction is another skill run, never a hand edit.
- **A rule is lost in the merge.** Ninety-nine rows is a lot to carry. Mitigation: the review phase walks
  the mapping table and the complexity review's "What stays as it is" list against the new text.
- **Untrue claim carried forward.** "A cached view runs no Worker code" is not verified; W1 checks the
  docs and keeps only what they support. `docs/architecture.md` must be checked line by line against code.
- **Numeral collisions.** After the remap, "Principle VII" means Access and Security, not Private Data.
  A mechanical find-and-replace would be wrong; each citation is remapped by meaning from the tables.
  The tables are the record the review checks.
- **Full CI tier.** Script, test, `src/` and `astro.config.mjs` comment changes put the PR in the full
  tier (about 8–11 minutes). Accepted. Comment edits in `src/` and `astro.config.mjs` cannot change the
  build output or any baseline, so no visual baseline refresh is expected.
- **Skill files are regenerated by Spec Kit.** `speckit-plan` and `plan-template.md` may be overwritten
  by a future Spec Kit upgrade, which would bring back the Constitution Check. Note it in the PR body.
- **Parallel siblings.** Other worktrees may edit `docs/setup.md`, `CLAUDE.md` or the skills. Merge
  `origin/main` before the gate and resolve by meaning.

## Review round 1

Changes after the fresh-eyes review (`report.md`), made with one more `speckit-constitution` run:

- C1, H1, H2, H3, L2, L3 restore wording the first run dropped. The outline above is updated to match.
- H4 and H5 remove the two sentences that went beyond issue #259 (tests not restating wording or
  literal configuration; a departure needing an amendment, not a plan note). Row 96 of the mapping
  table stands: the layer-naming rule is back in I.
- L11 drops "Tests come before the implementation they cover" and moves the `docs/testing.md`
  pointer from Workflow into I. Line count is now 230, inside acceptance 3.
- The Sync Impact Report lists old to new titles, every new obligation and the follow-ups. It names
  old titles, so acceptance 5 hits the report (history, as the review's L7 said).
- H7 fixes the `docs/setup.md` principle blocks from item 15 on; a script compared all 27 blocks
  with the registry and with `origin/main`. L8 and L9 correct `docs/architecture.md`, `CLAUDE.md`
  and `docs/writing.md`.
