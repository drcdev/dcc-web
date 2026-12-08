# Review: constitution 6.0.0 (issue #259)

Fresh-eyes review of `chore/constitution-6-0-0` against `origin/main`, 2026-12-08.

## Verdict

Not ready to merge as it stands. Every named control in the complexity review's "What stays as it is"
list is present in 6.0.0, and the scope is clean: outside docs, skills, templates and the constitution,
every changed line is a comment, the `ConstitutionPrinciple` type, a `principles` array or one of the two
`items.test.ts` expectations (plus one `describe` label in a comment-only remap). Nothing weakens the
visual project or any other check. But one binding rule was dropped while `docs/testing.md` still cites
it, the Astro-docs rule lost its MUST wording, two new rules go beyond the issue, one statement about
the edge cache is false, the Sync Impact Report says nothing is deferred, and the `docs/setup.md`
principle blocks are shifted by one section from item 15 onward.

Counts: 1 CRITICAL, 7 HIGH, 11 LOW.

## Findings

### CRITICAL

**C1. "Every test task names its layer" was dropped, and `docs/testing.md` still says Principle I makes it binding.**
5.0.1 Development Workflow: "Every test task names its layer, and testing the same behaviour at a second
layer needs a written reason." 6.0.0 `.specify/memory/constitution.md:41-42` keeps only "Each behaviour
has one primary layer, the cheapest that can observe it. A second layer needs a written reason."
`docs/testing.md:198-199` says "The constitution's Principle I makes this rule binding: every test task in
the pipelines names its layer". No reason is given (plan row 96 does not mention it).
Fix: in constitution line 41, after "the cheapest that can observe it." add "Every test task names its
layer." (one skill run).

### HIGH

**H1. The Astro-docs rule lost its MUST / MUST NOT.** `constitution.md:70-73`: "consult them before
deciding, not memory of older versions or third-party tutorials. If the MCP is unavailable, say so … and
use docs.astro.build." 5.0.1 IV: "Agents MUST consult it … and MUST NOT rely on memory of older Astro
versions or on third-party tutorials when the official docs cover the topic … It MUST NOT silently proceed
from memory." The meaning survives, but "not memory of …" is a fragment and the prohibition on silently
proceeding is gone. Fix: "Agents MUST consult them before an Astro choice and MUST NOT rely on memory of
older versions or third-party tutorials where the docs cover the topic. If the MCP is unavailable, the
agent says so in the plan or notes and uses docs.astro.build; it MUST NOT proceed silently from memory."

**H2. "Reviewed against the spec" was dropped from test-first.** 5.0.1 I: "Tests are written, reviewed
against the spec, and seen to fail before implementation begins." 6.0.0 `constitution.md:30-31` keeps
"seen to fail" only. Neither #259 nor the plan's row 3 gives a reason. Fix: "… starts with a test that
describes the expected behaviour, is checked against the spec where there is one, and is seen to fail
…", or record the removal and its reason in the Sync Impact Report.

**H3. "Every page is … served from the edge cache" is false.** `constitution.md:94`. `src/pages/404.astro:14`
and `src/pages/500.astro:14` call `Astro.cache?.set(false)`; `src/pages/sitemap-[collection].xml.ts` answers
`no-store`; neither is in `CACHE_ROUTES` (`src/config/cache.ts`). 5.0.1 scoped the rule to "a public page
that shows content from the CMS". Fix: "Every page is rendered on request. A public page that shows CMS
content is served from the edge cache; a cached view reads no database."

**H4. New rule beyond the issue: "a test does not restate wording, page copy or a literal configuration
value"** (`constitution.md:28-29`). #259 asks only that tests are for behaviour, accessibility and
standards with no pixel comparison. The review doc removes doc-wording tests in C3 and display pinning in
B1, but keeps `workflows.test.ts` and `config-files.test.ts`, which pin the CI layout. On merge the repo
breaks the new rule: `tests/unit/site/docs-writing-structure.test.ts` pins `/no CMS account/i`, and this
chore itself edits `tests/unit/setup/items.test.ts` to pin literal `principles` arrays. Fix: drop the
clause now and add it in the amendment that lands with B1/C3, or narrow it to "a test does not pin page
copy or pixel output" and list the existing exceptions as follow-ups. Don should decide.

**H5. New rule beyond the issue: "A departure from a principle needs an amendment, not a plan note"**
(`constitution.md:202-203`). A3 replaces the Constitution Check with "the plan names any principle it
touches"; it does not remove 5.0.1's route for an exception "explained in the plan's complexity section".
This is a tightening Don did not ask for; `.specify/templates/plan-template.md` still has a Complexity
Tracking table. Fix: delete the sentence, or keep it and list it under "Added" in the Sync Impact Report
so Don approves it knowingly.

**H6. The Sync Impact Report says "Follow-ups: none deferred" and omits the new rules.**
`constitution.md:11-14`. On merge the repo does not yet meet Principle I: the visual project stays in the
gate until #260 (B1) and the doc-wording tests until C3. The plan also carries the secret-deletion check
(`CONTACT_READ_TOKEN`, `IP_HASH_SALT`) and the tasks-template layer field (C1). The "Added" line lists
only settings, widgets and the agent account, not H4, H5, "removing a test layer is its own reviewed
change", "Data an endpoint derives is kept apart", or the bucket sized "to stay inside the Workers AI free
allocation". Fix: list those follow-ups with their issue numbers, and list every new obligation under
"Added".

**H7. `docs/setup.md` principle blocks are shifted by one section from item 15 on.** Checked by pairing
each block with its heading. Wrong now (shown / should be, per `scripts/setup-check/items.ts` and the plan
table):
- 15 Web Analytics `:444`: loses its sentence about Cloudflare Web Analytics, which moved down.
- 16 Contact bindings `:598`: IX and the Web Analytics sentence / IV, VI, VIII.
- 18 Live hosts `:769`: IV, VI, VIII / IV, IX.
- 19 Content database `:863`: IV, IX / IV, V, VIII.
- 21 Session store `:907`: IV, V, VIII / IV, VI.
- 22 CMS secrets `:937`: IV, VI / VI, VII.
- 23 Admin sign-in rules `:974`: VI, VII / VII.
- 24 Admin set up `:1026`: VII / II, VI, VII.
- API rate-limiting rule `:1060`: II, VI, VII / IV, VII plus the "A zone rule is not Worker configuration"
  sentence.
- HTTP DDoS attack alert `:1072`: IV, VII and the zone-rule sentence / VII.
- Plan tier `:1085`: VII / VIII.
Items 17 and 20 match only by chance. No test compares the doc with the registry, so the run stayed
green. This puts text under the wrong headings, so it is rated HIGH, not LOW. Fix: rewrite the eleven
blocks to the values above (the registry is right).

### LOW

- L1 `constitution.md:94`: "A cached view runs no Worker code" was dropped. The adapter's `cacheCloudflare()`
  says it uses "Cloudflare's built-in Worker caching layer" (`node_modules/@astrojs/cloudflare/dist/cache/index.js`).
  If the Astro caching guide confirms a cached hit skips the Worker, restore the clause.
- L2 `constitution.md:54`: 5.0.1's "every pull request follows the same flow" is gone. Add it back to II's first bullet.
- L3 `constitution.md:78-79`: "that block alone gets a site renderer" lost "alone". Restore it.
- L4 `constitution.md:27-28`: the standards list names valid HTML and the feed, which B4 has not built yet.
  It reads as a rule of purpose, so it is fine; note it in the PR body.
- L5 `constitution.md:65-66`: "it creates drafts only" is stated as fact, but `docs/writing.md:20-22` says
  EmDash's docs do not say whether a Contributor can edit published content. The MUST NOT on lines 63-64
  still governs. Make confirming that a precondition in #254.
- L6 `constitution.md:7-8`: "Modified" gives numerals only, not old → new titles (the skill's format), and
  omits that parts of 5.0.1 VIII went to V (model changes) and VI (verified destination).
- L7 `constitution.md:9`: the stale-citation grep hits the Sync Impact Report's own "Security Baseline and
  Development Workflow are folded in". This is history and is fine.
- L8 `docs/architecture.md:40`: "Pages are cached at the edge for 5 minutes" has the same overreach as H3.
  Say "Pages with a rule in `src/config/cache.ts`".
- L9 `CLAUDE.md:90` and `docs/writing.md:18` run past the file's wrap. Rewrap them.
- L10 `astro.config.mjs:102` still says "the pages are prerendered". This was already there, and D3 owns it.
- L11 Length: 223 lines (208 without the report) against the issue's "about 150". Cuts that lose no rule:
  "Tests come before the implementation they cover" (line 42) repeats lines 30-31. Workflow's first bullet
  repeats II (machine account, auto-merge) and I (gate). The Workflow test-placement pointer could join I's
  placement bullet. VII's abuse bullet repeats VIII's bucket. The Sync Impact Report could drop the
  renumbering line, which the headings show.

## Rule walk (5.0.1 → 6.0.0)

| 5.0.1 rule | Now | Status |
|---|---|---|
| Preamble: built by agents, no interpretation, this doc wins | Preamble | same (wider: plan, skill or instruction) |
| I: code/config change starts with tests, seen to fail | I:30-33 | narrowed, sanctioned by #259 (A2) |
| I: tests "reviewed against the spec" | — | **loosened, no reason (H2)** |
| I: applies to components … deployment scripts | I:32-33 (+ CI) | same |
| I: content has no test; templates on seeded content | I:34-35 | same |
| I: test layers | I:36-40 (+ build, budget) | same / tightened |
| I: done only when green locally and in CI | I:50 | same |
| II: full gate in CI; deploy only from `main` after CI | I:43-44 | same |
| II: CMS content without deploy or CI | I:48-49 | same |
| II: preview per branch; may require sign-in | I:45, VII:156-157 | tightened (Access required) |
| II: failed check blocks; never skipped, disabled, weakened; fixing a test is its own change | I:46-47 | same (+ removing a layer) |
| III: Don's approval, ruleset, CODEOWNERS, machine account | II:54-58 | same (+ `verify`, no bypass, both true) |
| III: every PR follows the same flow | — | removed, no reason (L2) |
| III: auto-merge after final push; Don checks the body's asks | II:59-61 | same |
| III: only Don publishes; agent MUST NOT publish, change, or hold such an account or token | II:62-64 | same |
| III: agent may create a draft | II:65-66 | same, settled per #254 decision |
| IV: Astro best practices; docs MCP is source of truth; MUST consult; MUST NOT rely on memory; MCP down → say so | III:70-73 | **vaguer, MUST removed (H1)** |
| IV: first-party for Astro, Cloudflare, EmDash | III:74-77 | same |
| IV: custom code only if no first-party option; plan names it | III:80-81 | same |
| IV: recorded EmDash exception | III:82-84 | same |
| IV: built-in block failing CSP or a11y alone gets a renderer | III:78-79 | same, "alone" lost (L3) |
| V: CMS pages on request, edge cache, no DB, purge, lifetime | IV:94-96 | same, "runs no Worker code" dropped (L1); overbroad (H3) |
| V: page with no CMS content prerendered | — | removed: untrue (no file under `src/pages` prerenders) |
| V: three server groups; adding is an amendment | IV:97-104 | same (+ adding an `/api/` endpoint, implied by 5.0.1's named list) |
| V: public routes are read-only | IV:99-100 | same; list in architecture.md |
| V: admin signed-in only; media route open | IV:101-102 | same |
| V: contact API detail | VI:140-142, VII:161-162, arch | same |
| V: questions API detail | VI:145, VII:163-164, VIII:182-183, IV:103-104, arch | same |
| V: no client JS unless needed; islands late; readable without JS | IV:105-107 | same |
| VI: authored content list, D1 for nothing else, R2 | V:118-120 | tightened (+ settings, widgets, sanctioned by A5) |
| VI: everything else in Git by PR | V:121-122 | same |
| VI: model in content DB, baseline committed | V:123-125 | same |
| VI: body is built-in blocks; component beside, never inside | V:126-127 | same |
| VI: visitor never sees unpublished | V:128-129 | same |
| VI: field rules on save; template MUST NOT fail | V:130-132 | same |
| VI: backups apart; proven restore | V:133-134 | same |
| VI: no public page reads CMS before the restore | — | removed: finished gate (slice 7 drill, PR #240) |
| VI: content not mirrored to Git | V:134 | same |
| VII: contact is the only personal data; minimal fields; nothing logged | VI:138-139 | same |
| VII: never stored; one fixed destination from config; no IP or fingerprint | VI:140-142 | same (+ no retrieval endpoint, from V) |
| VII: preview emails marked; privacy policy | VI:143-144 | same |
| VII: CMS holds Don only; machine account no personal data; comments and forms off | VI:146-148 | same |
| VII: secrets rule | VI:149-150 | same |
| VIII: Cloudflare best practices | IV:92-93 | same |
| VIII: one Worker; when the Worker runs | IV:92, arch | same |
| VIII: prerendered pages served without the Worker | arch (static files) | removed in part: untrue |
| VIII: config, migrations, crons through CI; exceptions | IV:108-112 | same |
| VIII: model changed by Don only, preview first, PR updates baseline | V:124-125 | same |
| VIII: HTTPS; same-origin; bearer token; origin is not access control | VII:158-160 | same |
| VIII: Turnstile server-side; empty bucket calls no model | VII:161-163 | same |
| VIII: admin only through Access, Don alone; token checked on every request | VII:154-155 | same |
| VIII: Access before an empty content DB is first served | — | removed: finished gate; VII:154 covers any served DB |
| VIII: every preview and version address behind Access; Don + one service token | VII:156-157 | same |
| VIII: preview never binds production | IV:113-114 | same |
| VIII: Workers Free; risk accepted; Paid $5 without amendment, PR states cost | VIII:178-181 | same |
| VIII: D1 queries indexed; contact only to verified destinations | VIII:183-184, VI:141 | same |
| IX: $13 ceiling; free tiers; cost stated in plan and PR | VIII:175-177 | same |
| X: WCAG 2.2 AA; CWV good; budget fails the gate; no ads or tracking; admin outside | IX:188-194 | same |
| XI: Spec Kit phase list | Workflow:198-201 | removed: untrue (#259), replaced by pipelines as run |
| XI: Spec Kit naming, one feature per branch, worktrees | Workflow:204-207 | same (naming as run) |
| Tech: stack, EmDash, design system, package manager, CI | IV:88-91 | same |
| Tech: storage, KV sessions, Images, Email Routing on drc.dev, analytics | V, VI, IX, arch | same |
| Tech: new tools follow IV | III:80-81 | same |
| Security: header contract and parity test | VII:165-166 | same (`tests/unit/site/header-contract.test.ts` and others exist) |
| Security: hashed CSP, no `'unsafe-inline'`; admin policy only under `/_emdash/` | VII:167-168 | same |
| Security: admin and previews behind Access | VII:154-157 | same (stated once) |
| Security: Dependabot | VII:169 | same |
| Security: ruleset `setup/github-ruleset.json` | II:55 | same |
| Security: abuse limits | VII:161-164 | same |
| Security: visitor data untrusted | VII:170-171 | same |
| Workflow: Constitution Check | Workflow:202 | removed (A3), replaced |
| Workflow: exceptions explained in complexity section | Workflow:202-203 | **tightened, unsanctioned (H5)** |
| Workflow: cite the Astro docs page | — | removed (A3) |
| Workflow: tests before implementation | I:42 | same |
| Workflow: placement, one primary layer, second needs a reason | I:41-42, Workflow:208 | same |
| Workflow: every test task names its layer | — | **missing, no reason (C1)** |
| Workflow: scope; plain-language site writing | Workflow:210-211 | same |
| Governance | Governance | same |

The "What stays as it is" list: the ruleset, the gate and never weakened, Access on admin and previews,
no production binding in previews, only Don publishes, the contact data rules, secrets, hashed CSP, the
header parity test, $13 and the bucket, WCAG 2.2 AA and the budget, and backups with the proven restore
are all found above. The memory guard for heavy runs lives in `CLAUDE.md`, not the constitution, as before.

## Acceptance outputs

- Version line: `grep -c '^\*\*Version\*\*: 6.0.0'` → 1; report line 3 says `5.0.1 → 6.0.0`.
- `grep -c '^### '` → 9, headings in the planned order and with the planned titles.
- `wc -l`: before 347, after 223 (limit 230). The issue estimated about 150.
- `awk 'length > 100'` on the constitution and `docs/architecture.md` → nothing.
- Forbidden words (`prerender`, `both Workers`, `emdash-roadmap`, `Constitution Check`, `NEEDS`, `TODO`,
  `Fly.io`, `Spec Kit's built-in process`) → none.
- Paths in `docs/architecture.md` → all exist.
- Stale-citation grep → one hit, `constitution.md:9`, in the Sync Impact Report (L7).
- `"XI?"` grep in setup-check and tests → empty; `ConstitutionPrinciple` is `"I"` … `"IX"`.
- `CLAUDE.md` says 6.0.0 and names `docs/architecture.md`.
- Vitest under the guard: `tests/unit/setup/`, `tests/unit/setup-check/`,
  `tests/unit/site/docs-writing-structure.test.ts`, `tests/unit/site/docs-content-structure.test.ts`,
  `tests/unit/ci/changed-paths.test.ts`: 45 files, 760 tests passed, `RUN_EXIT=0`, peak 1323 MB.
- Citation spot-checks: all `.claude/skills`, `src`, `tests`, `scripts`, `.github` and `docs/testing.md`
  numerals match their subject, except that `docs/testing.md:198` cites a rule I no longer holds (C1).
  `items.ts` arrays match the plan table and make sense (for example `session-store` → IV, VI, and
  `github-secret-scanning` → VI, VII). `docs/setup.md` does not match from item 15 on (H7).

## Before and after

347 lines and 11 principles, plus Technology Constraints, Security Baseline and Development Workflow,
become 223 lines (208 without the report) and 9 principles plus Workflow and Governance. That is
against the issue's "about 150".

## Follow-ups for the PR body

- #260 (B1): the visual project is still in the gate, though 6.0.0 says pixel comparison is not a layer.
- C3: the doc-wording tests still restate wording (only if H4's clause stays).
- Don confirms `CONTACT_READ_TOKEN` and `IP_HASH_SALT` are gone from the `dcc-web` Worker.
- C1: the tasks-template layer field, and the "/deliver and /tweak demand tests however small" wording.
- B4: HTML validation and feed validation, which 6.0.0 names as standards.
- #254: confirm a Contributor cannot edit a published entry before making the account.
- `speckit-plan` and `plan-template.md` may be overwritten by a Spec Kit upgrade, which would bring
  back the Constitution Check.

## Round 2

Fresh-eyes review of commit 4af725ab and the whole branch against `origin/main`, 2026-12-08.

### Verdict

Ready to merge. Every round-1 CRITICAL and HIGH is closed in the text. The fix round changes only
the listed lines, adds no obligation and drops no rule (the deleted "Tests come before the
implementation they cover" is the test-first bullet's own "seen to fail before the change is made").
The `docs/setup.md` blocks now equal the registry item by item, and their explanatory sentences match
`origin/main`. `docs/architecture.md` is true against the code. What is left is six LOW items: one stale
citation the round-1 grep could not catch, three wording or layout fixes, one gap in the "Added" list,
and one pre-existing code comment.

Counts: 0 CRITICAL, 0 HIGH, 6 LOW.

### Round-1 findings

| Finding | Status | Evidence (current text) |
|---|---|---|
| C1 | closed | `constitution.md:49-50` "Every test task names its layer. A second layer needs a written reason."; `docs/testing.md:198` is true again |
| H1 | closed | `:81-83` "Agents MUST consult them before an Astro choice and MUST NOT rely on memory … it MUST NOT proceed silently from memory." |
| H2 | closed | `:38` "is checked against the spec where there is one". 5.0.1 had no qualifier, but chores and bugs have no spec, so the scope is the same |
| H3 | closed | `:104-105` "Every page is rendered on request. A public page that shows CMS content is served from the edge cache" |
| H4 | closed (removed) | `:35-36` ends at "Pixel comparison is not a test layer." |
| H5 | closed (removed) | `:212` "A plan names any principle the change touches and says how it complies." 5.0.1's exception-in-the-complexity-section route goes with the checklist (listed under Removed) |
| H6 | closed, one gap (N4) | `:12-22` "Added" names six items; "Follow-ups" names #260, C3, B4, C1, the two secrets and #254 |
| H7 | closed | all 27 blocks checked with my own script (below) |
| L2 | closed | `:63-64` "and every pull request follows the same flow" |
| L3 | closed | `:89` "alone gets a site renderer" |
| L6 | closed | `:6-11` old titles → new titles, VIII's split named, including V and VI |
| L8 | closed | `docs/architecture.md:40-41` "Pages with a rule in `src/config/cache.ts` …; the 404 and 500 pages and the per-collection sitemap are not cached" |
| L9 | closed | `CLAUDE.md:90-93` and `docs/writing.md:18-24` rewrapped (other long lines in those files were there before) |
| L11 | partly | "Tests come before…" cut, and the Workflow placement bullet folded into I. The file is still 230 lines (see Measurement) |
| L1 | out, by decision | — |
| L4, L5, L10 | unchanged, PR-body notes | — |
| L7 | gone | the Sync Impact Report no longer names old section titles |

### Spot-check against 5.0.1 (Principles III, VII, VIII and the Security Baseline)

- III: review, ruleset, CODEOWNERS, machine account, auto-merge, Don's checks of the body, only Don
  publishes, MUST NOT publish, change or hold such a role. All present (`:63-75`). "Auto-merge is armed
  on every pull request" now reads "after the final push", and the restored "every pull request follows
  the same flow" covers it. The MCP-off clause is a tightening that the #259 decision comment records.
- VII: contact-only personal data, minimal fields, no logging, never stored, fixed destination, no IP or
  fingerprint, preview marking, privacy policy, CMS accounts, comments and forms off, secrets. All in VI
  (`:148-160`), with "verified" and "no retrieval endpoint" added from 5.0.1 V and VIII.
- VIII: best practices, config, migrations and crons through CI with the same three exceptions, model
  changes, HTTPS, same-origin and bearer token, Turnstile, empty bucket, admin Access with a token check
  on every request, previews behind Access with one service token, no production binding, Workers Free
  and the move to Paid, indexed queries, verified destinations. All present. The first-serve gate is
  gone, but `:164-165` puts the admin behind Access always, which covers any new database.
- Security Baseline: header contract and parity test, hashed CSP, admin policy only under `/_emdash/`,
  Access, Dependabot, ruleset, abuse limits, untrusted visitor data. All in VII and II. The
  `public/_headers` mechanism moved to `docs/architecture.md:44`.
- Technology Constraints: "Contact API … uses no Cron Trigger" is not stated, but a scheduled handler
  is server-side code outside the three groups, so IV (`:107-108`) still makes it an amendment. The
  drc.dev sending domain moved to `docs/architecture.md:62` as endpoint detail (A6).

No binding 5.0.1 rule is weaker.

### The "Added" items that go beyond #259's list (for Don)

- "removing a test layer is its own reviewed change" (I): this follows from 5.0.1's "never weakened to
  get a change through" and "fixing a wrong test is its own reviewed change". It is how B1 / #260 is
  already planned (its own PR). A clarification, not a new rule.
- "adding an /api/ endpoint is an amendment" (IV): 5.0.1 V named each endpoint and said "Adding to them
  is an amendment". This restates it.
- "the questions bucket fits the Workers AI free allocation" (VIII): this can be checked in the repo.
  `worker/src/questions/config.ts:8-13` states the sizing rule against `FREE_NEURONS_PER_DAY`, and
  `worker/test/questions-config.test.ts:35-37` asserts `2 x (capacity + refill) x worst case <= 10,000`.
  It is existing practice, now written down.
- The follow-ups keep one carried TODO (the two old secrets, from 4.0.0), although #259 says the
  header's carried TODOs go. Round 1 asked for it so that the check is not lost. Don may prefer to
  move it to an issue.

None is a real new rule, so none is HIGH.

### New findings

#### LOW

- **N1** `worker/src/contact/email.ts:1` says "(Constitution VII)". The fixed, verified destination is
  now VI (Privacy and Secrets), and VII is Access and Security. The round-1 grep looks for "Principle"
  and could not catch "Constitution VII". Fix: "(Constitution VI)". The PCRE grep
  `(?i)constitution\W{1,3}(?:[a-z']+\W){0,3}(?:I|II|…|XI)\b` finds no other stale citation.
- **N2** `constitution.md:38-41`: the H2 edit left a short line, "fail before the change is made. This
  covers". Fix: reflow lines 37-41 to the 100-column wrap.
- **N3** `constitution.md:80-81`: "for every Astro choice; Agents MUST consult" has a capital after a
  semicolon. Fix: end the sentence with "…every Astro choice." and start "Agents MUST consult…".
- **N4** `constitution.md:12-15`: "Added" leaves out three new or widened statements. "Data an endpoint
  derives is kept in a database apart from the content database" (`:113-114`) generalises 5.0.1 V's
  questions-only clause. The layer list now names build tests and the performance budget (`:47-48`),
  which closes 5.0.1's carried TODO. "The CMS agent endpoint (MCP) stays off" (`:75`) is arguably
  inside "the draft-only agent machine account". Fix: add "layers name build tests and the budget (I);
  data an endpoint derives is kept apart from content (IV)".
- **N5** `constitution.md:229-230`: the file ends with two extra blank lines (5.0.1 ended with one
  newline). Fix: remove them; `wc -l` becomes 228.
- **N6** (already there, not from this branch) `src/lib/worker-entry.ts:3-5` says
  `run_worker_first` names "every page drawn on request" and that every other address "never reaches
  this code". `wrangler.jsonc` lists only `/api/*`, `/_emdash/*` and `/_image`, and with no
  `not_found_handling` every address without a file reaches the Worker (as `docs/architecture.md:17-20`
  correctly says). Fix in D3 with the other stale prerender comments, not in this chore.

### Checks

- **`docs/setup.md`** (my own Node script, which pairs each `**Constitution principle**` block with its
  heading, the registry and `origin/main`): there are 27 blocks on both sides. Every block with a
  registry item (24) has numerals equal to `items.ts` `principles`, in order. Each sentence after the
  dash is the same as on `origin/main`. The only change is Plan tier, where the sentence was in
  parentheses and is now after a dash with the same words. The three blocks without an item: API
  rate-limiting rule IV, VII plus the "A zone rule is not Worker configuration" sentence; HTTP DDoS
  attack alert VII; Plan tier VIII. Each matches its subject.
- **`docs/architecture.md`**: every statement matches the code on this branch.
  - The Worker and its entry: `wrangler.jsonc` and `src/worker.ts`.
  - Crons are `[]`, and there is no `scheduled` handler.
  - `run_worker_first` is the three patterns, and there is no `not_found_handling`.
  - All 19 files under `src/pages` export `prerender = false`, and the route list is complete.
  - `CACHE_ROUTES` and `{maxAge: 300, swr: 60}`.
  - 404 and 500 call `Astro.cache?.set(false)`, and the sitemap redirect is `no-store`.
  - The router answers two paths, with a JSON 404 for any other.
  - Contact: same-origin, a 10,240-byte cap, the trap field, Turnstile, the sender on drc.dev and one
    log line per request.
  - Questions: same-origin, `{slug, hash, fresh}`, the source fetched in-process through the `ASSETS`
    stand-in, `DB`, `AI` and the config module.
  - The bindings table and the three required secret names.
  - EmDash options: `mcp`, `coEditing` and `registry` are false, and the default role is 10
    (Subscriber).
- **Scope** (`git diff origin/main...HEAD`): outside docs, skills, templates, the constitution,
  `CLAUDE.md`, the CODEOWNERS comment and the chore directory, the only changes are:
  - comments, including the `astro.config.mjs` comment, which is now true;
  - the `ConstitutionPrinciple` type (`"X"` and `"XI"` removed);
  - 24 `principles` arrays;
  - two `items.test.ts` expectations;
  - one `describe` label.
  No `"X"` or `"XI"` is left in `scripts/` or the setup tests. No check is weakened or disabled.

### Acceptance outputs

- Version line: `grep -c '^\*\*Version\*\*: 6.0.0'` → 1. The Sync Impact Report says `5.0.1 → 6.0.0`.
- `grep -c '^### '` → 9, from I. Tests and the Release Gate (NON-NEGOTIABLE) to IX. Accessible, Fast
  and Private.
- `wc -l`: 347 before, 230 after (228 without the two trailing blank lines, N5).
- `awk 'length > 100'` on the constitution and `docs/architecture.md` → nothing.
- Stale-citation grep: every numeral hit is a correct 6.0.0 citation. History hits in the
  constitution's Sync Impact Report: 2 (`:3` and `:5`, "5.0.1"). There is one more hit,
  `.specify/templates/constitution-template.md:38`, Spec Kit's placeholder example
  "Development Workflow", which was there before and is not a citation. No "Security Baseline",
  "Technology Constraints", "Constitution Check" or "Constitution 5" hits.
- Vitest under the guard, run as `bash scripts/run-guarded.sh 400 pnpm exec vitest run
  tests/unit/setup/ tests/unit/setup-check/ tests/unit/site/docs-writing-structure.test.ts
  tests/unit/ci/changed-paths.test.ts`: 44 files, 707 tests passed, `RUN_PEAK_MB=1090`, `RUN_EXIT=0`.

### Measurement

| | Before (5.0.1) | After (6.0.0) |
|---|---|---|
| Lines (`wc -l`) | 347 | 230 (228 without trailing blanks; 205 without the 23-line Sync Impact Report) |
| Principles | 11 | 9 |
| Other sections | Technology Constraints, Security Baseline, Development Workflow, Governance | Workflow, Governance |

The issue's estimate was "about 150". The plan's limit is 230, and the file is at that limit.
