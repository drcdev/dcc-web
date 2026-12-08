# Roadmap coverage mapping (W1, issue #226)

One row per `##` or `###` section of `docs/emdash-roadmap.md` at `origin/main`. W6 deletes the roadmap only after
every row is "moved" or "history". The roadmap stays in git history.

| Roadmap section | Moved to, or left in history |
|---|---|
| Title and opening notes | History: the status of a finished project. |
| Summary | History: the plan's overview. The facts it states are in the rows below. |
| Where the site is today | History: describes the file-based site that no longer exists. |
| What EmDash and Worker Previews are today | History: a snapshot of the tools at planning time. Current facts are in `docs/setup.md` and `docs/operations.md`, from each tool's own docs. |
| Target state | Moved: `docs/operations.md` "Why the site is set up this way" (rendering, previews, databases) and `docs/content-model.md` ("What stays in code", "What a body may contain"). |
| Decisions | Moved: `docs/operations.md` "Why the site is set up this way" (decisions 2, 4, 5, 6, 7, 8, 9, 10, 13, 14). Decisions 1, 3, 11 and 12 are in `docs/content-model.md` ("What a body may contain", "What stays in code", Taxonomies). The recommendation column is history. |
| Answers and review findings | Moved: the answers that still govern are in the same section of `docs/operations.md`. The review findings are history. |
| Decision 15: what a body may contain | Moved: `docs/content-model.md` "What a body may contain" (the rule, the four answers and the after-column of the component table). |
| Slices | History: the build order. |
| Slice 0: spike | History. |
| Slice 0 results (spike run 2026-12-01) | History, except what later slices built from it, which is in the setup, operations and content-model docs: Access on the admin and previews, previews not edge-cached (`docs/operations.md`), the Workers Free CPU risk (`docs/operations.md` "Known risks"). |
| Slice 1: constitution 5.0.0 | History: the constitution holds the result. |
| Slice 2: Worker Previews on `dcc-web` | History. Current facts are in `docs/setup.md`. |
| Slice 3: retire `dcc-web-preview` | Still open as #216. Its issue body is its spec (W9). `docs/operations.md` names it. |
| Slice 4: server foundation | History. Current facts are in `docs/operations.md` ("After a publish") and `docs/setup.md`. |
| Slice 5: EmDash installed | History. Current facts are in `docs/setup.md`. |
| Slice 6: fixture seed, test harness and migration tools | History. The harness is described in `docs/testing.md`. |
| Slice 7: backups and copying content | History. The routines are in `docs/operations.md`. |
| Slices 8 to 11: move content | History. |
| Slice 8, 9, 10, 11 and 12 status | History. |
| Slice 12: test suite consolidation | History. The result is in `docs/testing.md`. |
| Slice 13: documentation, skills and issues | This chore (#226). |
| Functionality that may be lost: Guarantees about content (1 to 6) | Moved: `docs/content-model.md` "Lost guarantees". |
| Review, history and recovery (7 to 11) | Moved: `docs/content-model.md` "Lost guarantees". |
| Writing features (12 to 18) | Moved: `docs/content-model.md` "Lost guarantees". |
| Serving, performance and security (19 to 27) | Moved in part, as current fact: caching and purge, including the purge rate limit and silent failure (`docs/operations.md` "After a publish"), the Cloudflare Images free allowance (`docs/operations.md` "Known risks"), admin sign-in and plan (`docs/operations.md`), the header contract and CSP (`docs/testing.md`, the constitution). The rest is history. |
| Previews, tests and workflow (28 to 34) | Moved in part: shared preview content, the preview admin and Access (`docs/operations.md`), fixture-only CI (`docs/testing.md`). The rest is history. |
| Body content after decision 15 (35 to 38) | Moved: `docs/content-model.md` "Lost guarantees" ("Body content"). |
| What does not change | History. |
| What is gained | History. |
| Test simplification | Moved: the rule "built-in blocks are tested as a reader sees them" and the noindex rule are in `docs/testing.md` "Where a test goes". The group counts and the gate shape are already in `docs/testing.md` or are history. |
| Documentation overhaul | This chore's plan (W1 to W8). |
| Constitution amendment | History: the constitution holds the result. |
| Risks | Moved: `docs/operations.md` "Known risks". Risks of the build itself (a stalled migration, content loss in migration, cost over the ceiling while on Free) are history. |
| Rollback | Moved: `docs/operations.md` "Going back" (content and model). The slice 2 and 3 rollback steps are history. |
| Sources and confidence | History. |
