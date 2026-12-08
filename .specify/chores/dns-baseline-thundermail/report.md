# Review (fresh eyes): dns-baseline-thundermail

Reviewed `git diff origin/main...HEAD` against `plan.md`, read-only. The review subagent could not write this file, so the orchestrator committed its text and filled in the live after-measurement.

**Summary.** W1–W3 are done as planned. The one directed extra is in W3: the `_dmarc` content gained a trailing `;` (`setup/dns-baseline.json:26`). The baseline equals the zone, every entry is in the form the checks match, no check logic changed, and the guard test is at least as strong as before.

**Findings.** CRITICAL 0 · HIGH 0 · LOW 2
- LOW `.specify/chores/dns-baseline-thundermail/plan.md` Acceptance 2: still says to expect one `_dmarc` `<`/`>` pair against the interim value `v=DMARC1; p=none;`. Now that the `rua` is restored the expected diff is empty; the W3 note records the change. It is a history record, so no edit is needed.
- LOW `tests/unit/setup-check/checks/mail-records.test.ts:89`: the test title "when an iCloud record differs" describes the synthetic fixture (lines 20–27), which the plan keeps. It is accurate, but a reader may take it for the live provider.

**1. Scope.** `git diff origin/main...HEAD --stat` lists 8 files. Each is named in the plan's Acceptance 6: the baseline, its guard test, `mail-records.ts` and its test, `contact-email.ts:7`, `docs/setup.md:612-613`, `SKILL.md:176`, and `plan.md`. Check logic, `schemas.ts` and the fixtures are unchanged.

**2. Baseline equals the zone.** The export (with the live `_dmarc` value) was saved to a scratch file and the plan's `jq` diff run against it. It printed nothing (`DIFF_EXIT=0`), and `.records | length` is 19. Each entry is in the form the checks match:
- **MX:** `mail.thundermail.com`, priority 10. Parity compares MX/SRV priority (`dns-records-parity.ts:48`), and the mail check builds `10:mail.thundermail.com`.
- **SRV:** content is `"<weight> <port> mail.thundermail.com"` with priority 0. Parity matches it after only `trim()`, and the Cloudflare API gives the same form.
- **TXT:** unquoted, no trailing dots. Only the apex AAAA carries `proxied: true`. www is left out on purpose.
- **Schema:** the file passes `dnsBaselineSchema` (`schemas.ts:21-49`). It has strict keys, MX and SRV have priorities that are not null, and every `ttl` is above 0.
- **Mail check (step 5):** `isMailRecord` picks up MX, every TXT, and the `tm1`–`tm3._domainkey` CNAMEs. TXT answers are joined chunks (`providers/dns.ts:67`) and `normalizeTxtContent` keeps the trailing `;`, so the DMARC value matches the live record exactly. The apex TXT group expects {SPF, Google}, which is exactly what the zone holds. CNAMEs are lower-cased with no trailing dot.

**3. Coverage mapping** (`tests/unit/setup/dns-baseline-schema.test.ts:63-95`):
- **MX:** was two iCloud hosts by presence. Now it is exactly one `mail.thundermail.com` with priority 10, which is stronger.
- **SPF:** was `v=spf1` plus `include:icloud.com`. Now it is `v=spf1` plus `include:spf.thundermail.com`, the same strength. The `apple-domain=` assertion is dropped because that record no longer exists.
- **DKIM:** was the name only. Now it is `tm1`–`tm3`, each a CNAME whose content ends in `.dkim.thunderhosted.com`, which is stronger.
- **New SRV and MTA-STS/TLS-RPT assertions:** these are real. Each `.some(...)` fails if its record is missing.
- **`_mta-sts` id:** the test pins only the `v=STSv1;` prefix, so a rotation does not touch it. The baseline itself pins the exact id.
- **DMARC/CAA and proxied/www blocks:** unchanged.
- **`mail-records.test.ts:114-117`:** now pins the new provider-neutral `nextAction` verbatim.

**4. No weakening.** No check file other than the `nextAction` string (`mail-records.ts:60`) changed. The synthetic iCloud fixtures in `mail-records.test.ts`, `dns-records-parity.test.ts` and `tests/fixtures/providers/cloudflare/dns-records-duplicate-*.json` are untouched. "Add the zone's mail records (MX, SPF and DKIM) to setup/dns-baseline.json." is neutral and accurate: those are the families the check groups on.

**5. Leftovers.** The `git grep` for iCloud terms (outside `specs/` and `.specify/`) hits only synthetic test data: the 3 fixture JSONs, `dns-records-parity.test.ts` and `mail-records.test.ts`. Nothing says the domain's mail is iCloud. Mail wording elsewhere is still accurate:
- `docs/setup.md:96-145` and `scripts/setup-check/items.ts:124,140-144` say "MX, TXT or DKIM CNAME" with no provider, no record count and no selector name.
- `docs/operations.md` has no mail-record text.
- `SKILL.md:176` is neutral.

**6. Docs wording.** The two docs lines are plain and declarative, with no change-log narration. No `_shared/` block is restated.

**7. Diff stat.** Every file is planned.

## Measurement

| | `pnpm setup:check` against the live zone |
|---|---|
| Before (main, 2026-12-08) | 22 of 24 complete. Steps 4 and 5 missing, 17 parity differences. |
| After (this branch, 2026-12-08, after Don restored the `_dmarc` `rua`) | 24 of 24 complete. Step 4: "Every record in the baseline matches the Cloudflare zone." Step 5: "Every recorded mail record still answers unchanged at both public resolvers." |

Mechanical comparison (offline, reference file with the live `_dmarc`): empty diff, 19 records.

## Follow-ups for the PR body

- **`_mta-sts` id rotation:** when Thundermail changes its MTA-STS policy, the `id=` changes. Step 4 then reports a content mismatch plus an unexpected record. Step 5 also goes missing, because `isMailRecord` includes every TXT, and both stay missing until the baseline is updated. A later chore could match that TXT by its `v=STSv1;` prefix.
- **Issue #136** (DMARC tightening): its premise that only iCloud sends now reads that only Thundermail sends. The issue itself is out of scope.
- **SRV records** are guarded by step 4 (parity) only. Step 5 resolves MX, TXT and DKIM CNAME, not SRV. This is unchanged by design.
- **`_smtp._tls` reports** go to `postmaster@doncoleman.ca`. Don may want to confirm that address exists at Thundermail. This is informational, not a check.

## Addendum, 2026-12-08: `_mta-sts` removed

After the review, Don deleted the `_mta-sts` TXT record from the zone: no policy file is served at `mta-sts.doncoleman.ca`, so the record announced a policy that does not exist. The baseline entry is removed and the guard test now asserts the baseline lists no `_mta-sts` record (written first, seen red). The baseline holds 18 records. The live `pnpm setup:check` reads 24 of 24 complete with the record gone. The "`_mta-sts` id rotation" follow-up above no longer applies. Issue #136 now names Thundermail, and the `postmaster` alias exists.
