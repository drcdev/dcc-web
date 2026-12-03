# Quickstart: checking slice 5

These are the scenarios that show the feature works. Commands follow the Local toolchain rules
in `CLAUDE.md`: run `node -v` first, and use `source ~/.nvm/nvm.sh && nvm use` in the same
command if it is not the `.nvmrc` version. Bound long runs with `perl -e 'alarm N; exec @ARGV'`.
Invariants are in `contracts/configuration.md`, and the model is in `data-model.md`.

## 1. Install (from 2026-12-02 19:42 UTC)

```sh
pnpm add -E emdash@1.7.0 @emdash-cms/cloudflare@1.7.0 @astrojs/react@7.1.9 react@19.3.1 react-dom@19.3.1
pnpm add -DE @types/react@19.3.3 @types/react-dom@19.3.0
```

**Expected**: pnpm installs with no release-age refusal and no `minimumReleaseAgeExclude`
entry. Record any peer warning in the task notes.

## 2. Seed and description

```sh
pnpm exec emdash seed seed/seed.json --validate
pnpm exec vitest run --project unit tests/unit/content-model
```

**Expected**: "Seed file is valid", with no warnings. The seed and description tests pass. The
validate command opens no database (docs `reference/cli.mdx`).

## 3. Generated baseline

1. Start `pnpm exec astro dev` on an empty local state.
2. `POST /_emdash/api/setup` with `{ "title": "dcc-web", "includeContent": false }` to
   `http://localhost:4321`.
3. Stop the server.
4. `git diff emdash-env.d.ts` shows the six collections and their fields.

`astro dev` uses passkeys, so no Access token is needed.

**Expected**: the description test passes against the regenerated file. Re-running the steps
gives no diff.

## 4. Build and "nothing a visitor sees changes"

```sh
pnpm run build
```

Compare every `dist/client/**/*.html` with a build of `origin/main`:

```sh
diff -r <main-build>/client <branch-build>/client
```

**Expected** (spec FR-016): every HTML file is byte for byte the same, except that the one page
that renders the self-assessment names its loader script by a new hashed file name (Vite moves
the preload helper into a shared file). Every other file outside `_astro/` is the same, the
sitemap, `robots.txt`, `_headers` and `_redirects` included, and every file `main` writes under
`_astro/` is there and unchanged apart from that loader. The new files under `_astro/` are the
admin's client code (52 scripts and two stylesheets), the shared preload helper and 23 full-size
image originals that no page links to. No public page's policy gains a hash, and no public page
loads an admin file (build test P1, P2). Record the result in the PR body (research R14).

## 5. Local gate (changed-paths tier)

Run the changed-paths tier through the usual wrapper (memory: check in before a full verify).
The tier includes these, and none of them changes a threshold or a snapshot:

- `config-files`
- `astro-config`
- `middleware`
- `worker-entry`
- `deploy-preview`
- `no-content-reads`
- the `content-model` tests
- the setup-check tests, including the registry, docs, walkthrough and provider tests
- the crawl test (`tests/unit/site-check/crawl.test.ts`)
- the E2E specs `admin`, `no-content-reads` and `header-contract`
- the budget, CSP, visual and a11y projects

**Expected**: green, apart from W6 before the hand-off.

## 6. The hand-off

Follow `contracts/handoff.md`. Then:

```sh
pnpm setup:check --item content-database --item media-bucket --item session-store --item emdash-secrets --item admin-access
```

**Expected**: five items complete, then W6 is green.

## Preview checks for Don (`[PREVIEW-CHECK]` in the PR body)

Each check names the requirement it confirms. Walk checks 1 to 5 before approving (FR-022c), and
approve only when you can do checks 6 and 7 the same day (FR-012a). An item still open at the
merge stays listed and is walked after it; the slice is not done until each has a result
(FR-034). Note any admin barrier you meet (FR-033).

**On this pull request's preview, before approving:**

1. **Sign-in and setup** (FR-012, FR-012a, FR-012b, SC-001). Open
   `https://<alias>-dcc-web.drc-dev.workers.dev/_emdash/admin`.
   - Access asks for sign-in, because "Previews only" covers it.
   - Complete setup with "include sample content" **unticked**.
   - Confirm you are the only user, the user is your own account, and the role is Admin.
2. **The model** (FR-003, FR-014a, FR-017, SC-001). The admin lists six collections (Posts,
   Pages, Projects, Career steps, Reading paths, Now), two taxonomies (EmDash's own Categories
   and Tags, each on Posts and Projects) and two menus (Header, Footer), all empty.
   - A database set up before 2026-12-02 also lists Topics and Themes, and its Categories and
     Tags are on Posts only. Setup applies the seed once, so these do not change by themselves.
     Don removes Topics and Themes and attaches Categories and Tags to Projects by hand, once
     on production and once on a preview (every preview shares one database). Both were done
     on 2026-12-03; the steps stay here as the record:
     1. In the admin, open Topics, choose "Delete taxonomy" under "More actions", and confirm.
        Do the same for Themes. Both are empty.
     2. The admin has no screen for changing which collections a taxonomy is attached to, but
        EmDash's own API does it (`PUT /_emdash/api/taxonomies/<name>`). With the admin open and
        signed in, run this in the browser's console:

        ```js
        for (const name of ["category", "tag"]) {
          const r = await fetch(`/_emdash/api/taxonomies/${name}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "X-EmDash-Request": "1" },
            body: JSON.stringify({ collections: ["posts", "projects"] }),
          });
          console.log(name, r.status);
        }
        ```

        Each line should end in 200.
     3. Reload the admin and open a project that has been saved at least once. Its side panel
        shows a "Taxonomies" heading with Categories and Tags. The admin shows this panel only
        on a saved entry, so a new, unsaved post or project never has it. For a test draft, the
        Problem field takes one sentence of at most 140 characters that ends with a full stop,
        question mark or exclamation mark. Delete the draft afterwards.
   - No collection offers scheduling, comments or a plugin page.
   - The `diagram` field on a project accepts an SVG, and a body image does not.
   - Open the uploaded SVG's media address directly: it downloads rather than opening as a page,
     and its response carries a `sandbox` content security policy. Delete the test SVG after.
3. **Re-tests** (FR-011, FR-012a, FR-026).
   - The account step offered no passkey sign-up.
   - With only the service token, `/_emdash/api/content/posts` answers 401.
   - A second setup call (`POST /_emdash/api/setup`) made with only the service token answers
     `ALREADY_CONFIGURED`. This records whether the service token can still complete setup.
     Send the service token's two headers from your own store; never paste them into chat.
4. **The admin's own policy** (FR-013, FR-014). The admin works with no console errors except
   EmDash's own policy messages. View the source of a public page on the preview: there is no
   `'unsafe-inline'` and no `Server-Timing` header.
5. **The CI crawl** (FR-011). The `verify` crawl of the preview passed.

**On production, straight after the merge:**

6. **Anonymous access, before anything else** (FR-010, FR-012a, SC-002). In a private window,
   `/_emdash/admin` and `/_emdash/api/manifest` send you to Access sign-in. A media address under
   `/_emdash/api/media/file/` is not sent to sign-in, and answers not found. If the admin is not
   sent to sign-in, do not open it: follow FR-012b ("Access found missing or wrong").
7. **Sign-in and setup** (FR-012, FR-012b, SC-001). Open `https://www.doncoleman.ca/_emdash/admin`,
   sign in through Access, and complete setup with "include sample content" unticked. You are
   the only user, the user is your own account, and the role is Admin.
8. **The measurement (FR-025, SC-007, research R10).**
   1. Run `mkdir -p .cache/measure`, then
      `pnpm exec wrangler tail dcc-web --format json --env-file /dev/null > .cache/measure/tail.json`.
   2. Create a test post, save it once, wait a minute, then publish it.
   3. Stop the tail.
   4. Note each request's `cpuTime` and `outcome`, and the read and write queries in that
      minute from D1 > `dcc-web-content` > Metrics (research R10; if the dashboard has moved, use
      the database's metrics page in the current Cloudflare D1 documentation).
   5. Delete the test post.
   6. Report the figures to the agent, which records them in `docs/emdash-roadmap.md` under
      slice 5 in the docs-only follow-up pull request (FR-034).
   7. If either request was refused, move to Workers Paid ($5 a month), as Principle VIII
      allows, and report it; the follow-up pull request records the move and the new monthly
      cost.
9. **Setup check** (FR-023, SC-006). `pnpm setup:check --item admin-sign-in` reports complete
   for both databases.
10. **Public pages** (FR-016, SC-003). The site looks and behaves as before: the home page, a
    post, the contact form with one test message from you, and the questions panel.
