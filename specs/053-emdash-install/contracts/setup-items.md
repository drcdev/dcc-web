# Contract: setup items 19 to 24 ("Content management")

The six items are added to the registry (`scripts/setup-check/items.ts`). Every `dependsOn`
names an earlier item, as the existing registry test requires. Each also gets a
section in `docs/setup.md` and a section in `.claude/skills/setup-walkthrough/SKILL.md`, written
in the same shape as items 1 to 18. Each check returns `complete`, `missing` or `couldNotCheck`
through the helpers in `checks/shared.ts`. It never prints a secret value: it reads names,
counts and states only.

The read-only token in `.env` gains three permissions, which item 2 ("Local credentials") lists:

- Workers R2 Storage Read
- Workers KV Storage Read
- Access: Apps and Policies Read

These are the names on Cloudflare's API token permissions page, read 2026-12-02
(<https://developers.cloudflare.com/fundamentals/api/reference/permissions/>), all at account
scope. The plan wrote the first two with a colon ("Workers R2 Storage: Read"); the page has none.

The `CloudflareReader` gains three reads:

- `listR2Buckets(accountId)`: names and location only (the `cloudflare` SDK's `r2.buckets.list`)
- `listKvNamespaces(accountId)`: ids and titles only (`kv.namespaces.list`)
- `listAccessApplications(accountId)`: name, type, public destination URIs and, per policy, its
  decision and whether an Include rule is Everyone (`zeroTrust.access.applications.list`). Policy
  rule values, such as emails, are dropped in the reader.

The existing `listD1Databases`, `listWorkerSecretNames` and `listPreviewBaseSecretNames` reads
are reused. Item 24 needs one new D1 read, `readEmdashSetupState(accountId, databaseUuid)`, that
sends only its two fixed SELECT constants, `EMDASH_SETUP_SQL` and `EMDASH_USERS_SQL`. The
existing read-only test that allows one fixed SELECT is rewritten to allow exactly this set
(`contracts/configuration.md` S2).

Research R13 cited no Cloudflare page for the three permission names. The implement phase checked
them against the page above on 2026-12-02 and wrote them into item 2 and the manifest.

**Verified against the installed sources (2026-12-02).** EmDash 1.7.0 creates `options(name, value)`
and `users(id, email, ..., role)`; `emdash:setup_complete` is stored as JSON `true`; the Admin role
is 50. In Access mode setup completes without creating a user (the first identity Access admits
becomes Admin), so "setup complete with no user" is a real half-done state that item 24 reports as
missing. R2's list call returns `{ buckets }` in one response (not paged); KV and Access lists are
paged. The policies page calls the refusing action **Block**; the API's value is `deny`. The setup
check needs only `allow` and `bypass`.

| Order | id | title | phase | needsDon | principles | secrets (names) | dependsOn |
|---|---|---|---|---|---|---|---|
| 19 | `content-database` | Content database | before-merge | yes | VI, VIII, IX | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `local-credentials`, `cloudflare-worker` |
| 20 | `media-bucket` | Media bucket | before-merge | yes | VI, VIII, IX | same | `local-credentials` |
| 21 | `session-store` | Session store | before-merge | yes | VII, VIII | same | `local-credentials` |
| 22 | `emdash-secrets` | CMS secrets | before-merge | yes | VII, VIII | `EMDASH_ENCRYPTION_KEY`, `CF_ACCESS_AUDIENCE` (names only) | `cloudflare-worker` |
| 23 | `admin-access` | Admin sign-in rules | before-merge | yes | VIII | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `preview-access` |
| 24 | `admin-sign-in` | Admin set up | after-merge | yes | III, VII, VIII | same | `content-database`, `emdash-secrets`, `admin-access` |

## What each check confirms (`confirmedBy`)

- **19 `content-database`**
  - **Complete when:** D1 lists `dcc-web-content` and `dcc-web-content-preview`, both in WNAM.
    Their IDs equal `CONTENT_DB` at the top level and under `previews` in `wrangler.jsonc`, and
    the two differ.
  - **Missing when:** either is absent, or an ID does not match.
  - **Next action:** create the database through the setup script (handoff.md), or copy the ID
    into `wrangler.jsonc`.
- **20 `media-bucket`**
  - **Complete when:** R2 lists `dcc-web-media` and `dcc-web-media-preview`, and they match
    `MEDIA` at the top level and under `previews`.
  - **Missing when:** either is absent.
- **21 `session-store`**
  - **Complete when:** KV lists `dcc-web-session` and `dcc-web-session-preview`. Their IDs equal
    `SESSION` at the top level and under `previews`, and the two differ.
- **22 `emdash-secrets`**
  - **Complete when:** the names `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE` exist on
    `dcc-web` and in its Previews Base config.
  - **What it reads:** names only, from `listWorkerSecretNames` and
    `listPreviewBaseSecretNames`.
  - **It cannot compare values.** `docs/setup.md` says that the two audience values must differ
    and where each comes from.
- **23 `admin-access`**
  - **Complete when:** Access lists a self-hosted application on `www.doncoleman.ca/_emdash`
    whose policies are Allow policies, and a second application on
    `www.doncoleman.ca/_emdash/api/media/file` with a Bypass policy that includes Everyone.
  - **Live check:** an anonymous `GET https://www.doncoleman.ca/_emdash/admin`, without
    following redirects, answers a redirect to `*.cloudflareaccess.com`.
  - **Missing when:** an application is absent, has the wrong path, or has the wrong action.
  - **The check does not read the Allow policy's emails.** They are personal data, and the
    output is shown in chat.
- **24 `admin-sign-in`**
  - **Production:** the D1 query
    `SELECT value FROM options WHERE name = 'emdash:setup_complete'` is true on
    `dcc-web-content`, and `SELECT COUNT(*) AS n, MIN(role) AS low FROM users` gives exactly one
    user with role 50 (Admin).
  - **Preview:** the same on `dcc-web-content-preview`.
  - **Media stays open:** an anonymous `GET https://www.doncoleman.ca/_emdash/api/media/file/setup-check-probe`
    answers without an Access redirect (a 404 from the Worker).
  - **How it reports:** `missing` names which database is not set up, with "open
    `/_emdash/admin` on that host and sign in". `couldNotCheck` is used when the tables do not
    exist yet, which means the database has not been served.
  - **No personal data is printed.** The query reads the count and the role, never an email.

## What the checks cannot confirm (spec FR-023)

- **Secret values.** Item 22 sees names only. `docs/setup.md` says the two audience tags and the
  two encryption keys must differ, and where each comes from.
- **Who the Allow policy admits.** Item 23 does not read the policy's emails. The walkthrough has
  Don check the one address himself.
- **Whether the one Admin is Don.** Item 24 reads no email. Don confirms it in the admin (preview
  checks 1 and 7); recovery is spec FR-012b.
- **A missing token permission** gives `couldNotCheck`, naming the permission to add under item 2.

Item 16 (`contact-bindings`) keeps reporting any Cron Trigger as a problem. Its wording does not
change (FR-020).

## Tests (unit)

- **Each item** (`tests/unit/setup-check/checks/<id>.test.ts`) has a passing case and at least
  one failing case, both through fake providers, a `couldNotCheck` case for a missing token, and,
  where it uses a new read permission, a `couldNotCheck` case naming that permission.
- **The existing registry tests** (`tests/unit/setup/items.test.ts`) cover the new rows. Every
  item has a check, its order is unique, and its `dependsOn` refers to earlier ids. The item
  count changes from 18 to 24.
- **The existing docs tests** (`tests/unit/setup/drift.test.ts` and `docs-structure.test.ts`)
  check that `docs/setup.md` has one section per item with matching number and anchor. The
  intro's count changes from 18 to 24.
- **The walkthrough test** (`tests/unit/setup/skill-behaviour.test.ts`) checks the new step shows
  the hand-off script only for Don to run himself and never names the version-level secret or
  deploy commands.
- **The provider tests** (`tests/unit/setup-check/providers/`) hold the new reads read-only (S2)
  and map a missing permission to an error that names it.
- **Item 24** has a test that its SQL reads no column other than `value`, `role` and the count.
  That guards Principle VII.
