# Socratic tutor (M0)

The hosted tutor: an MCP server on Cloudflare that keeps each learner's courses, checks and reviews.

## Layout
- `packages/domain`: events, skill map, levels, projections (pure).
- `packages/scheduler`: ladder review scheduler (1, 3, 7, 14, 30, 60 days).
- `packages/capability`: contracts with scopes, turned into MCP tools.
- `packages/core`: the 11 M0 tools, SKILL.md, MCP registrations.
- `packages/learner-store`: the Learner Durable Object (SQLite, events and projections, rate limits), and the legacy MCP lane it hosts.
- `packages/auth`: personal tokens (`stp_…`) and the global D1 schema.
- `apps/api`: the Worker: `/mcp`, OAuth 2.1, sign-in by magic link, consent page.
- `apps/web`: the Effect UI web app (M0 spike: shows who is signed in through `/api`).
- `apps/infra`: the Alchemy stack (`dev` and `pr-<n>` stages, alerts).

## Run the checks
```
pnpm install
pnpm typecheck
pnpm test
pnpm lint
```

`pnpm lint` checks layering (no cross-layer imports, no adapters in the pure core, surfaces only in capability, no server code in the browser build) and fails any visible text that joins values with a separator. An exception needs a `// lint-allow <rule>: <reason>` comment.

## Deploy
Two inputs, set in `apps/infra/.env` (copy `apps/infra/.env.example`):

- `TUTOR_DOMAIN`: a domain whose DNS is on your Cloudflare account, such as `example.com`.
- `ALERT_EMAIL`: where failure alerts go.

Everything else comes from Alchemy. Signing in picks the account. The site's address is `tutor-<stage>.<TUTOR_DOMAIN>` (`tutor.<TUTOR_DOMAIN>` for `prod`), attached to the web Worker as a custom domain. That hostname is onboarded for Cloudflare Email Sending, and sign-in mail comes from `sign-in@` it. The consent key is an `Alchemy.Random` kept in state, and the sign-in check is a Turnstile widget the stack creates.

Sign in to Cloudflare once, in the browser. Choose OAuth, then All Scopes (Basic Scopes leaves out Email Sending, Turnstile and alerts), then your account:
```
cd apps/infra && pnpm alchemy profile edit --add Cloudflare
```
Then deploy:
```
cd apps/infra && pnpm alchemy deploy alchemy.run.ts --stage dev
```
Run Alchemy through `pnpm alchemy` (the package script), not `pnpm exec alchemy`: the script loads `cloudflare-node-stub.mjs`, without which Node can't import the Workers' code.

Sending to learners' addresses needs the Workers Paid plan; on the Free plan only verified addresses on the account get mail. Under `alchemy dev` the mail is saved as `.eml` files in `.alchemy/local/email` instead of being sent, and the sign-in check is skipped on localhost. In CI, providers read `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` instead of a profile.
