---
name: production-setup
description: Check or resume this site's production setup and rollout across Cloudflare Workers, D1, Turnstile, GitHub, Amazon SES/SNS and TinaCMS. Use for launch readiness, deployment status, missing infrastructure or provider access, and handoffs between sessions.
---

# Production setup

Start with `pnpm deploy:status` and the selected `deployment.production.json`. Use `-- --local` for offline inspection, `-- --hosted` for authenticated reads, or `-- --config FILE` for an explicitly selected target. Use `pnpm --silent deploy:status -- --json` for machine-readable output. Add `--d1-metadata` to hosted mode only after authorization to read the production ledger.

Start with the report's next action and explain the evidence for it. `configured` means the value is present locally. `verified` applies only to the exact observation. A GitHub build for the branch head, the versions currently receiving traffic, and a public form are separate observations. Missing permission or evidence is `unverified`; preserve that status in a handoff. Report known mismatches plainly. Check the pinned identities before asking for access or interpreting a result from a provider.

When a provider needs operator input, give the selected account or region and the exact missing observation. Cloudflare Access redirects and Turnstile markup can be observed publicly. A signed CMS login, successful form challenge, actual inbox delivery, and retention behavior need their own evidence. The Tina Content API can confirm read access to a project and branch. Use the Tina dashboard and a separately authorized publication test to verify its linked repository and publishing.

For setup and release actions, use [Deployment](../../../docs/DEPLOYMENT.md), [Releases](../../../docs/RELEASES.md) and [Production readiness](../../../docs/PRODUCTION_READINESS.md). A status check grants no authority to provision, apply SQL, push, deploy, publish content or send email. Use the separately authorized procedure and then rerun the relevant status check. Keep secrets in provider bindings or existing credential mechanisms.
