# Local development and production

The supported initial workflow is **local development + one production deployment per application**. Staging is optional and deferred. Preparation and isolated release-candidate packaging are implemented; neither publishes a website nor makes this starter production-ready. See [release candidates](RELEASES.md).

## Configuration ownership

Keep canonical project.json in local mode for development. Create a developer-owned deployment.production.json from deployment.production.example.json. Set application to exactly project.name. Initialized clients receive an inert example with their own application name. Fill in the account ID, final HTTPS origin and production infrastructure; these values are non-secret configuration. Never include tokens, secret keys or passwords. The input schema rejects unknown fields, including credential fields. Production infrastructure resolves from closed defaults, not from the local project's infrastructure. Explicitly configure every required production value.

Resource names derive from the application plus -production: Worker APPLICATION-production, D1 APPLICATION-production-db, Queue APPLICATION-production-outbound, DLQ APPLICATION-production-dead, and APPLICATION-production-welcome for the nurture Workflow. The database UUID must identify the actual production database. Queue and Workflow names are binding references, not resources created by this tool. The account ID and a custom-domain route are explicitly included in the plan. Hosted analytics, if enabled, must use that account and the same Worker/database identity. Account-wide limits may still be shared with other applications.

For an informational release, set `infrastructure.publicFormsEnabled` to `false` in the production target. The contact page shows direct contact details, the newsletter signup is hidden and the Worker rejects new contact and newsletter submissions. Keep both delivery flags disabled for that release. The default is `true` so existing local development and other targets keep their current form behavior. Release review and remote execution remain separate from this setting.

## Prepare locally

### Publish the existing informational site from Cloudflare Workers Builds

The informational Worker uses the non-secret target in
`scripts/deployment/informational-target.json`. Its build packages the static
site and hosted Tina editor in an isolated workspace and dry-runs the generated
Worker configuration before exposing it to the deploy command. The Worker serves
public pages and checks Cloudflare Access on `/cms` and its assets. This path
has no D1, queue, workflow or sending bindings.

For `ppconsulting-production`, open **Settings → Builds**. Use the repository
root and production branch `main`, with preview builds disabled. Set:

| Setting | Value |
| --- | --- |
| Build command | `pnpm run build:production` |
| Deploy command | `pnpm exec wrangler deploy --config .generated/production/wrangler.json` |
| Build variable | `TINA_CLIENT_ID` |
| Build secret | `TINA_TOKEN` (TinaCloud Content read-only token) |
| Optional build secret | `TINA_SEARCH_TOKEN` (TinaCloud Search token for `main`) |

With the optional Search token, the connected build enables TinaCMS content
search and publishes the search index for `main` after verification of the
Worker package. Only the indexing subprocess receives the write token. The
editor queries TinaCloud using the signed-in session. The local CMS indexes
the local checkout.

After the settings are saved, build the latest commit on `main`. Verify the
public change and that a signed-out request to `/cms` requires Cloudflare
Access. The guarded release-candidate workflow below still applies to releases
with forms, database changes or delivery.

### Prepare the restricted newsletter test

The connected `pnpm build:newsletter-commissioning` command reads the non-secret
`deployment.production.json` target and prepares the hosted CMS and newsletter
Worker under `.generated/newsletter-commissioning/`. Despite its historical name,
it also builds the public newsletter when `publicNewsletterEnabled` is explicitly
true, and applies the public build checks in that case. The separate
`build:production` command still produces the informational Worker. The
commissioning package requires the same Tina build inputs as the informational
build.

The public forms and campaign administration remain disabled. The test form at
`/cms/newsletter-test` uses the existing Access audience and checks that the
signed-in administrator is the configured test recipient. The compiled and
runtime recipient settings must agree. Only newsletter confirmation emails to
that address can reach SES, with a five-job daily dispatch allowance for this
target. The email's confirmation and unsubscribe links use the regular token
routes. Access restricts the private form to the approved account. The separate
Turnstile check on that form verifies the production widget and the `subscribe`
action without sending mail or registering an address.

Leave sending disabled during build and review. Before an authorized hosted
test, verify Access covers the private route, reconcile the production database
and pending migrations, and configure the Turnstile and signing secrets and AWS
runtime credentials. Verify the signed SNS subscription on
`/api/webhooks/ses` before the controlled test send. Enable sending only in the
commissioning target for that test. When switching the Git-connected deployment,
pair the commissioning build command with its own Wrangler output path;
otherwise a subsequent push will publish the informational Worker again.

### Build the public newsletter

The connected Worker can keep its existing build and deploy commands when opening
the public newsletter. For a build that specifically requires the public target,
use `pnpm run build:newsletter-production` and use the matching
`.generated/newsletter-production/wrangler.json` for deployment.

For a restricted contact test on a public newsletter deployment, set
`contactCommissioning` to `true` and keep `publicFormsEnabled` set to `false`.
The operator can submit a synthetic message at `/cms/contact-test` after
Cloudflare Access authentication and a Turnstile check. The Worker restricts
this action to the administrator configured as `notificationEmail`. It writes
the enquiry and enqueues the same notification used by the public form. Verify
receipt and the Reply-To header before closing the test route. After the
contact privacy and retention policy is ready, set `contactCommissioning` to
`false` and explicitly set `publicFormsEnabled` to `true` for the public form.
Set `contactRetentionMonths` in the same production target. Apply
`0008_contact_retention.sql` to the verified production D1 database before
deploying a build with retention configured. The privacy page displays this
setting when the contact form is public.
Keep `publicFormsEnabled` false to leave the contact form closed and set
`publicNewsletterEnabled` true to expose the Turnstile-protected newsletter form.
The public build requires `newsletterCommissioning` false, `sendingEnabled` true,
`newsletterRetentionEnabled` true, a transactional dispatch reserve, and reviewed
content and legal wording. Apply migration `0007_newsletter_retention.sql` through
the separately authorized migration procedure before deploying with retention on. Set
`marketingEnabled` separately after verifying campaign operation and unsubscribe
behavior. With marketing off, the Worker sends confirmation emails and records
confirmed subscriptions without enqueuing a welcome email.

The hosted build checks that the public newsletter form is present and the
contact form is absent. This check is separate from verifying Turnstile on the
production hostname and implementing the approved retention policy.

### Prepare a release candidate

Stop this checkout's owned dev launcher before changing module/configuration or running the complete checks.

```powershell
Copy-Item deployment.production.example.json deployment.production.json
# Edit deployment.production.json for this application, then:
pnpm deploy:prepare -- --target production --config deployment.production.json
```

The command requires an explicit target and file. It validates the current content against the production projection and writes .generated/deployment/production-plan.json. The result contains target/resource bindings, canonical project/content/theme/upload SHA-256 fingerprints and the target-file hash. It does not modify canonical project.json, content, local Worker configuration or local D1. It does not run a build, create resources, read secrets, apply migrations or call Cloudflare.

**Exit 1 is expected while release is blocked**, including after a valid plan was written. A written report is identified in command output; malformed configuration instead fails before replacing the report. Old reports may therefore remain after a failed attempt: do not interpret their existence as proof of the latest command's success. Fingerprints are diagnostic input snapshots, not a signed artifact or an atomic lock on a future deployment. The plan is never an executable Wrangler configuration.

The legacy pnpm deploy:check checks canonical project.json and remains blocked. Do not change canonical environment just to make it pass. Neither command has an override that grants release approval.

## Inspect an existing or incomplete setup

Run `pnpm deploy:status` from the application root. The command checks the production target, local Git checkout, public DNS and HTTPS, the pinned GitHub branch and its Cloudflare build, and the visible forms and CMS route. The JSON form is `pnpm --silent deploy:status -- --json`. Use `-- --local` for offline checks or `-- --config FILE` for another explicitly selected production target. Optional non-secret `status` metadata pins the GitHub repository and branch, AWS account ID, and Tina project ID and branch.

With `-- --hosted`, use a user-owned `CLOUDFLARE_API_TOKEN` restricted to the selected account with read access to the Worker settings, domains and Builds, the AWS CLI with an authorized read profile for the pinned SES account, and a read-only `TINA_TOKEN` if available. A `GH_TOKEN` or `GITHUB_TOKEN` may be used for private GitHub reads in hosted mode. The report never copies provider credentials or raw response payloads. Hosted mode can be partial. A separate `-- --hosted --d1-metadata` opt-in uses D1 Read access to fixed migration-ledger queries only after remote SQL is authorized. The command never applies migrations or initializes the ledger. [Cloudflare Builds token guidance](https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/#create-an-api-token)

The report distinguishes successful builds from live Worker versions and treats unobservable evidence as unverified. For signed CMS access, a live Turnstile challenge, actual email delivery and recovery, use the dedicated checks below and the existing commissioning workflow.

## Per-application setup still needed

1. Provision the application's production Worker identity, D1, Queue/DLQ, and optional Workflow; record the real IDs and final domain. Nothing is provisioned by preparation.
2. Verify Cloudflare Access coverage for CMS/admin/API operations, issuer/audience, admin/editor roles and actual signed login. Configure the hosted Tina project, correct repository/content branch and rebuild publication flow. With production only, main is a reasonable chosen content branch; that choice still needs explicit hosted configuration.
3. Verify the implemented CMS/public header separation and shared Turnstile client/server setup on the real hostname; see [form security](FORM_SECURITY.md). Configure secrets through reviewed secret bindings, outside source control and CMS.
4. Agree and implement data retention/deletion; review actual content, legal copy and consent language. Configure operator alerts and recovery ownership.
5. Keep sending/marketing disabled until sender authentication, feedback, allowed test recipients and ambiguous-delivery handling are verified. Commission the hosted deployment with controlled test data and no public launch announcement. Enabling sending is a separate reviewed step.
6. Qualify the selected profile's actual cloud capacity and provider analytics using controlled workloads. Local statement counts and dry-run output are not hosted CPU/row/entitlement evidence.

These are still mandatory release gates. A production-only choice removes the staging requirement; it does not waive technical readiness or authorize a public launch. The build/runtime identity contract, isolated artifact packaging and blocked command planning are implemented in [release candidates](RELEASES.md). Secret/resource and hosted CMS verification, upgrade/recovery qualification and an authorized remote executor remain future work. Remote mutations remain blocked.

## Checks and recovery before release

Run pnpm check, pnpm test, pnpm build and pnpm worker:check with the owned launcher stopped. These verify the local source, not a production-target build. Use release:build and release:verify to verify the production projection in an isolated release workspace, including exclusion of local showcase/templates, matching site origins and matching runtime bindings. These commands produce blocked candidates and never deploy. Rebuild static content after approved CMS changes.

Rehearse each forward migration against disposable local D1 with the relevant prior schema and test data. Before applying anything remotely, verify account and database UUID, inspect pending migrations and preserve a tested recovery point. Use only additive migrations while preparing compatible code rollouts where practical. Retain the prior code artifact and understand its database compatibility: code rollback does not undo SQL migrations. Never use real customer records for ordinary local tests.

## Command guard boundary

The owned scripts/wrangler.mjs wrapper permits only the exact documented worker:check dry-run, db:local migration and loopback local-dev shapes. It rejects remote operations, deployment aliases, environment overrides and extra flags. Existing internal verification harnesses also invoke pinned Wrangler directly with their own explicit local/dry-run arguments; they are not general deployment interfaces. Direct raw Wrangler or Cloudflare dashboard actions are outside this guard. This is an accidental-command safeguard, not account-level authorization or a sandbox for arbitrary shell access.

## Add staging later

Add a separately reviewed target configuration with independent account/resource references, domain, secrets, content branch and restricted sending policy. Reuse the shared Worker configuration builder rather than changing Page, content or CMS ownership. Staging support will require implementation and validation; no hidden staging resources or automatic branch deployments are created now.
