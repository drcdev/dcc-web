# Chore plan: dns-baseline-thundermail

Branch: `chore/dns-baseline-thundermail`, from `main` at d56c5464 (after #256 merged).
No GitHub issue (ad hoc chore; the PR closes nothing).

## Goal

Don moved the mail for `doncoleman.ca` from iCloud to Thundermail on purpose. The committed
baseline `setup/dns-baseline.json` still lists the iCloud records, so the setup check reports
"DNS records parity" (step 4, 17 differences) and "Mail records unchanged" (step 5) as missing.
The zone is the source and the baseline follows it: this chore rewrites the baseline to the
Thundermail records, and updates what mirrors it (its guard test, the one check message and test
that name iCloud, a code comment and two docs lines). No DNS record is changed by the PR. Decisions
by Don on 2026-12-08: the move is intended; the `_dmarc` `rua` lost in the move is restored by Don
in Cloudflare DNS, so the baseline's `_dmarc` entry, the DMARC wording in `docs/setup.md` and
issue #136 all stay as they are; `AAAA www.doncoleman.ca 100::` stays out of the baseline; CI is
the gate (locally only the setup and setup-check unit tests and `verify:quick`).

## Acceptance

1. **Live setup check (orchestrator, after implement).** `pnpm setup:check` against the live zone
   reports step 4 ("DNS records parity") and step 5 ("Mail records unchanged") complete and
   **24 of 24**. This is measured only after Don has restored the `_dmarc` `rua`. Until then the
   expected interim reading is step 4 and step 5 each showing exactly one difference, the
   `_dmarc` TXT, and nothing else; that interim reading is enough to prove the rest of the
   baseline. Before the PR the orchestrator also confirms the restored record with a public DNS
   lookup (`dig +short TXT _dmarc.doncoleman.ca @1.1.1.1` shows the `rua=mailto:…@dmarc-reports.cloudflare.net`
   value). These are orchestrator checks, not work items.
2. **Baseline equals the zone, record for record**, apart from `AAAA www.doncoleman.ca` (left out
   on purpose) and `_dmarc` (the restored value). Reference export (read-only from the Cloudflare
   API, 2026-12-08, sorted):

   ```
   {"type":"AAAA","name":"doncoleman.ca","content":"100::","priority":null,"ttl":1,"proxied":true}
   {"type":"AAAA","name":"www.doncoleman.ca","content":"100::","priority":null,"ttl":1,"proxied":true}
   {"type":"CAA","name":"doncoleman.ca","content":"0 issue \"letsencrypt.org\"","priority":null,"ttl":1,"proxied":false}
   {"type":"CAA","name":"doncoleman.ca","content":"0 issue \"pki.goog\"","priority":null,"ttl":1,"proxied":false}
   {"type":"CAA","name":"doncoleman.ca","content":"0 issue \"sectigo.com\"","priority":null,"ttl":1,"proxied":false}
   {"type":"CAA","name":"doncoleman.ca","content":"0 issue \"ssl.com\"","priority":null,"ttl":1,"proxied":false}
   {"type":"CNAME","name":"tm1._domainkey.doncoleman.ca","content":"tm1.doncoleman.ca.dkim.thunderhosted.com","priority":null,"ttl":1,"proxied":false}
   {"type":"CNAME","name":"tm2._domainkey.doncoleman.ca","content":"tm2.doncoleman.ca.dkim.thunderhosted.com","priority":null,"ttl":1,"proxied":false}
   {"type":"CNAME","name":"tm3._domainkey.doncoleman.ca","content":"tm3.doncoleman.ca.dkim.thunderhosted.com","priority":null,"ttl":1,"proxied":false}
   {"type":"MX","name":"doncoleman.ca","content":"mail.thundermail.com","priority":10,"ttl":1,"proxied":false}
   {"type":"SRV","name":"_caldavs._tcp.doncoleman.ca","content":"1 443 mail.thundermail.com","priority":0,"ttl":1,"proxied":false}
   {"type":"SRV","name":"_carddavs._tcp.doncoleman.ca","content":"1 443 mail.thundermail.com","priority":0,"ttl":1,"proxied":false}
   {"type":"SRV","name":"_imaps._tcp.doncoleman.ca","content":"1 993 mail.thundermail.com","priority":0,"ttl":1,"proxied":false}
   {"type":"SRV","name":"_jmap._tcp.doncoleman.ca","content":"1 443 mail.thundermail.com","priority":0,"ttl":1,"proxied":false}
   {"type":"SRV","name":"_submission._tcp.doncoleman.ca","content":"1 587 mail.thundermail.com","priority":0,"ttl":1,"proxied":false}
   {"type":"TXT","name":"_dmarc.doncoleman.ca","content":"\"v=DMARC1; p=none;\"","priority":null,"ttl":1,"proxied":false}
   {"type":"TXT","name":"_mta-sts.doncoleman.ca","content":"\"v=STSv1; id=18139500144460329770\"","priority":null,"ttl":1,"proxied":false}
   {"type":"TXT","name":"_smtp._tls.doncoleman.ca","content":"\"v=TLSRPTv1; rua=mailto:postmaster@doncoleman.ca\"","priority":null,"ttl":1,"proxied":false}
   {"type":"TXT","name":"doncoleman.ca","content":"\"google-site-verification=Fm2OA7X4UZwI7o4GLpWhUy23kctO23d63m8F8dSxr6g\"","priority":null,"ttl":3600,"proxied":false}
   {"type":"TXT","name":"doncoleman.ca","content":"\"v=spf1 include:spf.thundermail.com -all\"","priority":null,"ttl":1,"proxied":false}
   ```

   Mechanical comparison: save the block above (without the fence) to a scratch file `zone.jsonl`,
   then run from the repository root:

   ```
   diff <(jq -c '.records[] | {type,name,content,priority,ttl,proxied:(.proxied // false)}' setup/dns-baseline.json | sort) <(jq -c 'select(.name != "www.doncoleman.ca") | {type,name,content:(if .type == "TXT" then (.content | ltrimstr("\"") | rtrimstr("\"")) else .content end),priority,ttl,proxied}' zone.jsonl | sort)
   ```

   Expected output: exactly one `<`/`>` pair, the `_dmarc` TXT (baseline keeps the `rua` value;
   the export has `v=DMARC1; p=none;`). Any other line is a defect. The baseline therefore holds
   19 records.
3. **SRV form.** Each SRV entry is written as the API gives it: `content` is
   `"<weight> <port> <target>"` (e.g. `"1 443 mail.thundermail.com"`) and `priority: 0`. Reason:
   `dns-records-parity.ts` matches SRV content after only a `trim()` (no lowercasing or
   dot-stripping, unlike CNAME/MX) and compares `priority` for MX and SRV; the Cloudflare reader
   (`providers/cloudflare.ts` `listDnsRecords`) passes the API's `content` and `priority` through
   unchanged. The schema already allows SRV and requires a non-null priority for it.
4. **No provider name in check code.** `scripts/setup-check/checks/mail-records.ts` no longer
   names iCloud (or Thundermail); `grep -rn "iCloud\|icloud" scripts/ setup/ docs/setup.md
   .claude/skills/setup-walkthrough/SKILL.md tests/unit/setup/dns-baseline-schema.test.ts`
   returns nothing.
5. **Tests.** `bash scripts/run-guarded.sh 600 pnpm exec vitest run tests/unit/setup tests/unit/setup-check`
   and `bash scripts/run-guarded.sh 900 pnpm run verify:quick` green locally; CI `verify` green on
   the PR. The implement summary records the red runs of W1 and W2.
6. **Scope of the diff:** `git diff --name-only main` lists only `setup/dns-baseline.json`,
   `tests/unit/setup/dns-baseline-schema.test.ts`, `scripts/setup-check/checks/mail-records.ts`,
   `tests/unit/setup-check/checks/mail-records.test.ts`,
   `scripts/setup-check/checks/contact-email.ts`, `docs/setup.md`,
   `.claude/skills/setup-walkthrough/SKILL.md` and `.specify/chores/dns-baseline-thundermail/**`.

**Before measurement** (2026-12-08, `pnpm setup:check`): 22 of 24 complete; step 4 missing with
17 differences; step 5 missing.

**After (target):** 24 of 24 once the `_dmarc` `rua` is restored.

## Scope

**In:**

- `setup/dns-baseline.json`: remove both iCloud MX, TXT `apple-domain=…`, TXT
  `v=spf1 include:icloud.com ~all` and CNAME `sig1._domainkey`; add MX `mail.thundermail.com`
  (priority 10), TXT `v=spf1 include:spf.thundermail.com -all`, CNAMEs `tm1`/`tm2`/`tm3._domainkey`,
  the five SRV records, TXT `_mta-sts` and TXT `_smtp._tls`; keep the Google TXT (ttl 3600), the
  four CAA, the proxied apex AAAA and `_dmarc` unchanged. TXT content unquoted, names as FQDNs
  with no trailing dot, `ttl` 1 (Auto) except the Google TXT, `proxied` only on the apex AAAA.
- `tests/unit/setup/dns-baseline-schema.test.ts`: the must-exist block rewritten for Thundermail.
- `scripts/setup-check/checks/mail-records.ts` and its test: the empty-baseline `nextAction`
  becomes provider-neutral: `"Add the zone's mail records (MX, SPF and DKIM) to setup/dns-baseline.json."`
  Judgment: a provider-neutral message means the next provider change touches only the baseline,
  its guard test and docs, never check code.
- `scripts/setup-check/checks/contact-email.ts` line 7: "iCloud mail" → "its mail" (comment only).
- `docs/setup.md` line ~612: "its iCloud mail records stay as they are" → "its mail records
  stay as they are". `.claude/skills/setup-walkthrough/SKILL.md` line ~176: "its iCloud mail
  (guarded by item 5)" → "its mail (guarded by item 5)". Neutral wording for the same reason.

**Out:**

- Any DNS change (the `_dmarc` restore is Don's, in the dashboard).
- Issue #136, and the DMARC wording in `docs/setup.md` (line ~144).
- Tightening DMARC beyond `p=none`.
- The synthetic iCloud fixtures in `mail-records.test.ts` (lines ~22–41, 79, 89, 105–111),
  `dns-records-parity.test.ts`, `tests/fixtures/providers/cloudflare/dns-records-duplicate-*.json`,
  `next-action.test.ts`, `web-analytics.test.ts` and `schemas.test.ts`. Judgment: they stay.
  They are independent example data that never read the real baseline, so they are
  provider-neutral in effect; rewriting them would add churn and no coverage. Only the
  `nextAction` assertion (line ~117) and that test's title ("telling Don to add the iCloud
  records") change, because they pin the check's wording.
- `specs/**` and other chores' records under `.specify/chores/`, which describe history.
- Any change to check logic (SRV stays a step-4-only record type; `mail-records` already picks up
  TXT at any name and CNAME under `._domainkey.` from the baseline).

**Follow-ups for the PR body:**

- Don restores `_dmarc` to `v=DMARC1; p=none; rua=mailto:a689ba2b4e8e46018da5c62d5df6361c@dmarc-reports.cloudflare.net`
  (decided 2026-12-08); 24 of 24 depends on it.
- The `_mta-sts` id rotates when Thundermail changes its MTA-STS policy (see Risks); a later
  chore can decide whether parity should match that TXT by prefix.

## Constitution Check

- **I. Test-First:** W1 rewrites the guard test first and runs it red against the old baseline;
  W2 changes the `nextAction` assertion first and runs it red. Layer: unit, the cheapest that
  reads the file and the check's result.
- **II. Automated Release Gate:** no check skipped or weakened; the guard keeps must-exist
  assertions for MX, SPF, DKIM, DMARC and CAA and gains SRV and MTA-STS/TLS-RPT ones. CI `verify`
  is the gate by Don's decision.
- **III. Human Review of Every Change:** the PR opens from `drc-agents` and waits for Don's
  approval; nothing here changes review rules.
- **IV. First-Party Before Custom:** no new tool, library or service; the setup check already
  reads Cloudflare's API.
- **V. Cached by Default:** unchanged; no route or cache behaviour changes.
- **VI. Content in the CMS, Code in Git:** unchanged; the baseline stays a committed,
  schema-validated setup file.
- **VII. Private Data: Minimal and Protected:** DNS records are public; the `_mta-sts` id, DKIM
  targets and Google token are public values, not secrets. Nothing is printed from credentials.
- **VIII. Cloudflare Best Practices:** unchanged; no Worker, binding or zone setting changes.
- **IX. Cost Ceiling:** unchanged; no recurring cost.
- **X. Accessible, Fast and Private:** unchanged; no page output changes.
- **XI. Spec Kit Workflow:** one chore on its own `chore/<slug>` branch via `/chore`.
- **Security Baseline:** unchanged; `_headers`, Dependabot, Access and the ruleset are untouched.
- **Transition to the CMS:** not affected; no roadmap slice is touched.

## Work items

### W1 — Rewrite the baseline's guard test, then the baseline

- [x] W1 done

- **Files:** `tests/unit/setup/dns-baseline-schema.test.ts` (the "must-exist records" block),
  then `setup/dns-baseline.json`.
- **Test (first):** rewrite the must-exist block, run
  `bash scripts/run-guarded.sh 600 pnpm exec vitest run tests/unit/setup/dns-baseline-schema.test.ts`
  and record it red against the old baseline; then rewrite the baseline (Scope → In) and see it
  green, together with the schema-parse, proxied and "no www" cases, which are unchanged.
- **Coverage mapping (old → new):**
  - "has an MX to each iCloud mail host" (`mx01`/`mx02.mail.icloud.com`) → "has the Thundermail
    MX" (`MX doncoleman.ca mail.thundermail.com`; also assert its priority is 10, since parity
    compares MX priority).
  - "has the apex SPF, apple-domain and Google verification TXT records": the SPF assertion
    (`v=spf1` + `include:icloud.com`) → `v=spf1` + `include:spf.thundermail.com`; the
    `apple-domain=` assertion is removed with no replacement (Thundermail has no
    domain-ownership TXT; the record no longer exists); the Google assertion is unchanged.
  - "has the iCloud DKIM CNAME" (`sig1._domainkey`) → "has the Thundermail DKIM CNAMEs": each of
    `tm1`, `tm2`, `tm3._domainkey.doncoleman.ca` is a CNAME ending in `.dkim.thunderhosted.com`.
  - New: "has the Thundermail service SRV records": each of `_caldavs._tcp`, `_carddavs._tcp`,
    `_imaps._tcp`, `_jmap._tcp`, `_submission._tcp` is an SRV targeting `mail.thundermail.com`.
  - New: "has the MTA-STS and TLS-RPT TXT records": `_mta-sts` starts with `v=STSv1;` and
    `_smtp._tls` starts with `v=TLSRPTv1;` (prefixes only, so an `_mta-sts` id rotation does not
    touch the test).
  - "has the DMARC and CAA records" and the proxied/www block: unchanged.
  - Judgment on the new assertions: the file already guards every mail family the provider needs
    (MX, SPF, DKIM) plus the policy records (DMARC, CAA) by presence and prefix, not by exact
    value. The SRV and MTA-STS/TLS-RPT records are the same kind of thing (mail-provider records
    whose loss breaks mail clients or transport security, and which `dns-records-parity` fails on
    if missing), so they get the same presence-and-prefix style. No record-count assertion is
    added, matching the file today.
- **Layer:** unit.

### W2 — Provider-neutral `nextAction` in `mail-records`

- [x] W2 done

- **Files:** `tests/unit/setup-check/checks/mail-records.test.ts` (line ~114–117: test title and
  the verbatim assertion), then `scripts/setup-check/checks/mail-records.ts` (line ~60).
- **Test (first):** change the assertion to
  `"Add the zone's mail records (MX, SPF and DKIM) to setup/dns-baseline.json."` and the title
  to "…telling Don to add the zone's mail records…"; run the file and record it red; then change
  the string in the check and see it green. The synthetic iCloud fixtures in the same file stay.
- **Layer:** unit.

### W3 — Wording that names iCloud

- [x] W3 done

  Note: also set the `_dmarc` baseline content to the live value with its trailing `;` (owner restored the `rua`, 2026-12-08).

- **Files:** `scripts/setup-check/checks/contact-email.ts` (line 7 comment),
  `docs/setup.md` (line ~612), `.claude/skills/setup-walkthrough/SKILL.md` (line ~176).
- **What:** drop "iCloud" so each line names doncoleman.ca's mail without a provider (Scope →
  In). The DMARC paragraph in `docs/setup.md` (~144) is not touched.
- **Test:** no behaviour: n/a (comment and docs only). Acceptance 4's grep confirms; the
  existing docs-structure tests still run in the gate. Then run the targeted setup and
  setup-check unit tests and `verify:quick` (Acceptance 5).
- **Layer:** n/a.

Work-item count: **3**.

## Docs citations

None: no tool, library or API usage changes. The SRV form follows how the existing
`dns-records-parity.ts` and `providers/cloudflare.ts` already read Cloudflare's DNS records API
(Acceptance 3).

## Risks

- **Baseline written by hand from an export.** A typo shows as a parity difference. Mitigated by
  the mechanical `jq` comparison (Acceptance 2) and the live `setup:check` (Acceptance 1).
- **`_dmarc` interim state.** Until Don restores the `rua`, steps 4 and 5 each show one
  `_dmarc` difference and the summary reads 22 of 24. Expected; the PR waits for the restore and
  the orchestrator's public lookup.
- **`_mta-sts` id rotation.** The `id=` in `_mta-sts` changes whenever Thundermail (or Don)
  changes the MTA-STS policy. When it does, step 4 reports the `_mta-sts` TXT as "no Cloudflare
  record with this content" plus an unexpected Cloudflare record, and step 5 reports the
  `_mta-sts` TXT group differing at both resolvers; both go missing until the baseline's value is
  updated. The guard test is unaffected (prefix only). Named as a PR-body follow-up, not solved
  here.
- **Resolver propagation.** Step 5 reads 1.1.1.1 and 8.8.8.8; a cached old record makes it
  `pending` and the run is repeated later.

## Preview checks

None. Nothing here is visible on a preview deployment: the change is setup-check data, one check
message, tests and docs. The live `setup:check` and the `_dmarc` lookup are run by the
orchestrator before the PR (Acceptance 1), so no `[PREVIEW-CHECK]` item is needed.
