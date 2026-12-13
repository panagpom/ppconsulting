# Production setup status

## Goal

A maintainer resuming a setup or rollout should be able to run one command and see what is configured, what a provider actually confirmed, and what needs attention next. PPConsulting is the first installation. The workflow should be reusable by an independent site with the same deployment conventions and a different production target. A fresh setup and an already live setup must both yield a useful report.

## Approaches

1. A skill and runbook alone would centralize the instructions, with the assistant still collecting and interpreting each result manually.
2. A repository skill plus a read-only `deploy:status` command makes evidence collection deterministic and gives both humans and agents the same starting point. The owner selected this approach for the first version.
3. An executor for cloud provisioning or deployment would also carry out writes. That is a possible later project with separate requirements for permissions, recovery, and retry behavior.

## Workflow

The operator can ask the setup skill to check what remains or run `pnpm deploy:status` directly. The command reads the explicit production projection from `deployment.production.json` by default, with an optional `--config` for another file. By default it checks local configuration, public DNS and HTTP, and public GitHub build evidence when available. `--hosted` also uses available authenticated read access. `--d1-metadata` requires `--hosted` and opts into the fixed remote metadata queries after separate authorization. `--local` limits the report to local evidence, and `--json` emits the same report as structured data. `--hosted` and `--local` are mutually exclusive. Support Node 22/24 and the existing pnpm workflow on Windows and CI.

Optional typed, non-secret status metadata in the production target pins the expected GitHub repository and production branch, AWS account ID, and Tina project ID and branch. Existing targets may omit it. In its absence the report may show the observed Git origin and the branch in the build workflow as clues, but it does not treat them as proof that the checkout or a fork is the intended production repository. The SES account check requires an explicit expected account ID. The SNS topic account comes from its ARN and is checked separately. No expected provider identity is inferred from the current login.

```text
Target            ppconsulting.cc · production
Cloudflare D1     Configured · hosted migration state unverified
GitHub build      Verified · Cloudflare build succeeded for the remote main commit
Public contact    Verified · expected form and 12-month notice are visible
Amazon SES        Needs access · hosted checks require AWS credentials for the configured region
Next action       Re-run with --hosted after authenticating the AWS CLI
```

Every check has a stable key, scope, status, short explanation and, where available, timestamp and observed value. Reports use `verified` for the precise claim observed, `configured` for a valid local value, `unverified` for unavailable evidence, `needs_action` for a missing prerequisite or known mismatch, and `not_applicable` for a capability excluded from the selected target. A temporary provider error can leave one check unverified while the others complete. The report includes one prioritized next action, or says no actionable gaps were found in the checks performed. It has no overall production-ready flag. Exit `0` when the report completed, including partial reports, and use a nonzero exit for invalid invocation or an invalid/unreadable production target. Automation can evaluate stable check keys and statuses in JSON.

## Checks and boundaries

| Area | Evidence to collect | What the report can claim |
| --- | --- | --- |
| Target and repository | Existing production parser, selected profile and flags, local branch/commit, Git remote | Which target and source are under review. Uncommitted edits are indicated separately. |
| GitHub and Workers Builds | Remote production-branch commit and the Cloudflare build check for that exact SHA in the pinned repository | Whether that commit has a successful build. Missing checks or private repository access produce an unverified result. |
| Cloudflare | Public DNS and HTTPS, expected form markup and Turnstile configuration. Hosted checks compare the expected account, Worker/domain, active versions and traffic, and D1 binding/database. Where Builds exposes lineage, join active version IDs to source commits. With the D1 opt-in, compare the ledger with the canonical migration files using fixed schema and ledger SELECTs over a read-only API. | Which hostname, features, deployment and database are actually visible. Display every active version and its traffic share. Mark commit lineage unverified for a missing or expired Builds record. Visible Turnstile markup is evidence of client configuration. A public Access redirect is evidence for the tested route. Signed CMS access, a successful challenge and live data deletion require a separately recorded observation. |
| Amazon SES and SNS | Public DMARC and any verifiable DKIM records. With hosted credentials, verify AWS account, region, sender identity, DKIM status, and production sending status. Verify that the SES configuration set has an enabled Bounce and Complaint event destination for the exact SNS topic and that the topic has a confirmed HTTPS subscription for the production `/api/webhooks/ses` endpoint. | Which settings the provider confirmed and whether the feedback route is configured end to end. A successful provider settings query is separate from delivery to an inbox. When DKIM selectors cannot be derived from provider metadata, report that DNS check as unverified. |
| TinaCMS | Public route behavior and expected project/branch from the target. An authenticated read through the supported Content API can show project/branch access if credentials are available. | Whether the hosted entry is reachable or Access-protected, and whether an authorized Content API read worked. The linked GitHub repository, signed login, editing and publication still require an operator observation. |

Run only named read operations. Provider adapters use documented Cloudflare read endpoints, existing AWS CLI credentials, and supported GitHub read access where available. Wrangler remains part of the existing deployment and migration workflows. For opted-in D1 metadata, use the D1 Read permission and a fixed query allowlist. Keep raw provider output in memory only, and emit allowlisted summaries. Do not collect credential values, subscriber data, message bodies, or inbox contents. Commands get individual timeouts and never open login prompts. Access pending, provider failure, missing tools and wrong account are distinguishable. Account or target mismatch stops checks that depend on that identity. Authenticated checks use the target's configured identities and region, never fallback to another account. The command does not create resources, apply migrations, deploy, publish content, or send messages. Existing release command boundaries remain in place. [Cloudflare deployment lineage](https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/#find-the-commit-for-a-deployed-version) · [D1 Read API](https://developers.cloudflare.com/api/d1/methods/query/) · [Tina Content API](https://tina.io/docs/reference/content-api/content-delivery)

## Repository fit and acceptance

Reuse existing target parsing, Worker resource naming, release and deployment documentation. Add one repository skill with capability-specific links and a small CLI with independently testable provider adapters. The skill starts with the report, explains concrete manual checks when automation cannot verify them, and points separately authorized changes to existing deployment workflows. Provider pricing and product setup instructions stay in linked official docs. Keep this application as the test installation, with no external starter repository dependency.

Acceptance includes fixtures for a live target, a fresh setup, a forked checkout, a wrong account, unavailable tools and credentials, a partial provider outage, pending migrations, mixed traffic, and a successful build for a SHA other than the live release. Test redaction and confirm that the read-only modes never invoke a write command. Smoke-test the CLI on PPConsulting in local and public modes, then test hosted adapters when authorization and read credentials are available. Runtime capacity, inbox delivery, authorized cloud changes and full commissioning remain outside the scope of the status report.
