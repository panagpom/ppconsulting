# Production Setup Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a repository skill and `pnpm deploy:status` to show configured and observed production setup state and the next actionable step.

**Architecture:** Reuse the production-target parser and deployment naming. A read-only command combines independent local, public, and authenticated probe results into one stable report for people and automation.

**Tech Stack:** Node 22/24, pnpm 10.13.1, ESM, Vitest, built-in Node DNS and HTTP, and existing provider APIs/CLIs.

**Spec:** [Production setup status design](../specs/2026-12-13-production-setup-status-design.md)

## Global Constraints

- Use Node 22/24 and pnpm 10.13.1. Support Windows PowerShell and non-interactive CI without shell interpolation or fresh dependencies.
- `--local` is offline. Default mode uses local and anonymous public evidence. `--hosted` enables authenticated read-only probes. `--d1-metadata` requires `--hosted` and separately authorized remote SQL.
- Keep tokens out of source, reports and logs. A provider probe must never perform provisioning, deployments, migrations, publication, customer-data reads, or real sending. Preserve existing release command boundaries.
- Pin identity before authenticated lookups. Report missing evidence individually. A successful build, active release, public route, signed CMS login, successful challenge, and inbox delivery are distinct claims.
- New Markdown is in English. Keep the existing deployment and recovery runbooks as the owners of operational procedures.

## Review Focus

- Older targets and forks cannot cause inherited local values to be reported as verified production identity. Task 1 tests both.
- Broken network calls, rate limits and public redirects do not derail unrelated results or expose credentials. Task 2 tests partial failure and escaped/redacted output.
- Mixed Worker traffic, expired build history, and a successful build for a different commit cannot produce false production verification. Task 3 tests each case.
- D1 setup with a missing migration ledger must use only fixed SELECTs and must leave the ledger absent. Task 3 tests the request allowlist.
- Individual SES/SNS resources can exist without an operational feedback configuration. A Tina API read does not prove a linked repository or publishing. Task 4 tests both cases.

## File map

| File | Ownership |
| --- | --- |
| `scripts/deployment/production.mjs`, `scripts/deployment/production.d.mts`, `deployment.production.json` | Validated optional `status` metadata, separate from runtime infrastructure |
| `scripts/deployment/status.mjs`, `scripts/deployment/status-report.mjs`, `scripts/deployment/status-report.d.mts` | CLI, common report contract, and orchestration |
| `scripts/deployment/status-public.mjs` | Public DNS, HTTPS, and GitHub observations |
| `scripts/deployment/status-cloudflare.mjs` | Authenticated Worker lineage, bindings, and optional D1 metadata |
| `scripts/deployment/status-messaging.mjs` | Authenticated Amazon SES/SNS and Tina Content API observations |
| `tests/deployment-status-*.test.ts` | Isolated status and provider fixtures |
| `.agents/skills/production-setup/SKILL.md`, `AGENTS.md`, `docs/DEPLOYMENT.md` | Discovery instructions, operator workflow, and manual verification links |

### Task 1: Validated target and offline report

**Interfaces:** Extend `parseProductionTarget(raw, source)` to return optional `status` with optional strict `github: {repository, branch}`, `aws: {accountId}`, and `tina: {clientId, branch}`. Keep it outside `project` so that Worker generators do not consume it. In `status-report.mjs` define `Check` as `{key, scope, status, message, observedAt?, value?, action?}` and `Report` as `{target, checks, nextAction}`. `parseStatusArgs(args)` and `runStatus(options, dependencies)` produce a report. A dependency may collect evidence but must return only allowlisted `Check` values.

- [ ] Add `tests/deployment-status-core.test.ts`. Assert older production targets parse without `status`; reject malformed identity and URLs in metadata; reject mutually exclusive modes and `--d1-metadata` without `--hosted`; verify `--local --json` works with provider dependencies that throw if called; verify a forked `origin` never replaces the pinned repository; check a known mismatch takes priority over an optional unverified probe.
- [ ] Run `pnpm exec vitest run tests/deployment-status-core.test.ts` and confirm failures for missing interfaces.
- [ ] Implement the contracts and CLI, add `deploy:status` in `package.json`, and pin PPConsulting's already configured GitHub, AWS and Tina identities. Use `configured`, `verified`, `unverified`, `needs_action`, and `not_applicable` exactly. Exit 0 for a completed partial report and nonzero for invalid invocation or target. Keep the existing production doctor.
- [ ] Run the focused suite and `pnpm deploy:status -- --local --json`. Verify a stable report with no credentials and no provider access.

### Task 2: Public evidence

**Interfaces:** `collectPublicStatus(target, {fetch, resolveDns, now})` returns `Check[]`. Separate keys `github.branch`, `github.build`, `site.https`, `site.contact`, `site.newsletter`, `dns.dmarc`, and `tina.route`. Use pinned repository and branch for GitHub, the resulting SHA for its build check, and expected form state from the target.

- [ ] Add `tests/deployment-status-public.test.ts`. Cover success for the expected SHA, a missing or pending check, rate limit, DNS timeout while HTTPS passes, wrong or unexpected form state, missing privacy period, and a CMS redirect whose query contains sensitive values. A redirect to a different authority must never be treated as evidence that the site returned the requested page.
- [ ] Run the focused test and confirm it fails for the missing public adapter.
- [ ] Implement bounded GET/DNS probes with timeout, response size limits, redirect policy, normalized hostname, and per-check failure isolation. Identify Turnstile from public configuration only. Treat DMARC publication and DKIM selector evidence as narrower claims than an authenticated email pass. Keep GitHub and Cloudflare observations separate.
- [ ] Run the focused test and `pnpm deploy:status -- --json`. Inspect the PPConsulting result and verify it performs no authenticated reads.

### Task 3: Hosted Cloudflare and D1 metadata

**Interfaces:** `collectCloudflareStatus(target, options, {fetch, now, listMigrationFiles})` returns `Check[]` with `cloudflare.worker`, `cloudflare.activeRelease`, `cloudflare.d1Binding`, and `cloudflare.d1Migrations`. Reuse canonical Worker naming and expected D1 UUID. Allow authentication only through existing read credentials. Compare active version IDs and traffic against Builds lineage when supported.

- [ ] Add `tests/deployment-status-cloudflare.test.ts`. Assert each active version retains its traffic share; a successful unrelated build never verifies stale or mixed deployments; mark expired lineage unverified; stop dependent probes on binding/account mismatch; enforce no D1 queries by default and only fixed schema and migration-ledger `SELECT`s when opted in. Simulate an absent or inaccessible ledger without write/initialization calls. Compare ordered filenames and report pending or unexpected migrations.
- [ ] Run the focused test and confirm it fails for the missing Cloudflare adapter.
- [ ] Implement the probes against supported Cloudflare read endpoints or the pinned read-only CLI operations. Use a fixed D1 read API query allowlist, not the migration-list helper. Keep raw replies and credential values out of the report.
- [ ] Run the focused test. Perform a hosted smoke check where the required read access is available. Perform live ledger verification only when separately authorized.

### Task 4: Hosted AWS and Tina

**Interfaces:** `collectMessagingStatus(target, {runAws, fetch, now, resolveDns})` returns `Check[]` for `aws.account`, `ses.sender`, `ses.productionSending`, `ses.feedback`, `dns.dkim`, and `tina.content`. Use the pinned account and region, the configured sender/configuration set, and the topic ARN. Treat the Content API result and CMS access as separate observations.

- [ ] Add `tests/deployment-status-messaging.test.ts`. Assert wrong account terminates SES reads; missing AWS CLI and expired credentials are distinct from invalid configuration; a pending SNS subscription or a disabled/misdirected SES event destination fails feedback verification; absent DKIM selectors remain unverified; Tina Content API success does not mark its repository link, login or publication verified. Test no raw credential fields or provider errors enter output.
- [ ] Run the focused test and confirm it fails for the missing messaging adapter.
- [ ] Implement argument-array invocations of read-only AWS CLI commands with an explicit region and no CLI pager. Verify the configured topic, enabled Bounce/Complaint events and the exact confirmed HTTPS endpoint. When available, use an authorized Tina Content API read for the pinned project/branch and report only that access observation.
- [ ] Run the focused test and an authorized hosted smoke check. Record any account or credential limitations as unverified, independently of other provider results.

### Task 5: Skill discovery and end-to-end checks

**Interfaces:** `.agents/skills/production-setup/SKILL.md` is discoverable via `AGENTS.md`. It refers to `pnpm deploy:status`, protected manual checks, and existing separately authorized release procedures. Add only operator-only files to the runtime release inventory when an existing inventory contract actually requires them.

- [ ] Add an English paragraph in `AGENTS.md` directing production setup, handoffs and status requests to `.agents/skills/production-setup/SKILL.md`, `pnpm deploy:status`, `docs/DEPLOYMENT.md`, `docs/RELEASES.md`, and `docs/PRODUCTION_READINESS.md`.
- [ ] Create the skill with routing triggers, command modes, interpretation of `configured` versus `verified`, and a handoff for missing access or manual confirmation. Add a short deployment-doc section with example commands and their permissions. Keep configuration mutations and launch authorization in the existing workflow.
- [ ] Stop only the owned launcher if running. Run `pnpm check`, `pnpm test`, `pnpm build`, and `pnpm worker:check`. Smoke-test `pnpm deploy:status -- --local`, `pnpm deploy:status -- --json`, and available authorized hosted checks. Restart the owned launcher through `pnpm dev:cms` after acceptance when it was stopped for the checks.
- [ ] Review the diff against the design and confirm the status command caused no production mutations. Commit the reviewed implementation within the requested scope.
