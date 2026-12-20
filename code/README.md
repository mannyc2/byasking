# Socratic tutor

The hosted tutor: an MCP server on Cloudflare that keeps each learner's courses, checks and reviews.

## Layout

- `packages/domain`: events, skill map, levels, projections (pure).
- `packages/scheduler`: ladder review scheduler (1, 3, 7, 14, 30, 60 days).
- `packages/capability`: contracts with scopes, turned into MCP tools and HTTP endpoints.
- `packages/core`: the tools and their handlers, the ports they need, SKILL.md, the MCP registrations and the HTTP API.
- `packages/learner-store`: the Learner Durable Object. One learner's SQLite database, twelve tables: `learner` (settings and counters), `credentials` (personal tokens), `events`, `enrolments`, `skill_state`, `sessions`, `idempotency`, `rate_buckets`, `diagrams`, `jobs`, `transcript_turns` and `outbox`.
- `packages/auth`: signed personal tokens (`stp_…`) and the global D1 directory.
- `packages/design-system`: the tokens, and the primitives every surface is built from, with a web and an iOS view of each (a few fields are web only so far).
- `packages/diagram`: Effect Diagram v3 (`@effect-diagram/*` 3.0.0 from npm) integration: Tutor Look, multi-type checking/patching/SVG engine, Story timelines, headless Board, Effect UI `BoardView`/`DiagramView`, and agent verbs bridge.
- `packages/ui`: the components the screens are made of, such as `TodayScreen`, `LevelMeter` and `Reader`. Each has one logic file and a web and an iOS view.
- `apps/api`: the Worker: `/mcp`, `/api`, live updates, OAuth 2.1, sign-in by magic link, the consent page, and the queues for reminders and analytics.
- `apps/web`: the Effect UI web app.
- `apps/gallery`: every component and its variants, on each surface (`pnpm gallery`); how to add one is in `../docs/artifacts/component-gallery.md`.
- `apps/infra`: the Alchemy stack (`dev` and `pr-<n>` stages, alerts).

## Run the checks

```
pnpm install
pnpm typecheck
pnpm test
pnpm lint
```

`pnpm lint` checks layering (no cross-layer imports, no adapters in the pure core, surfaces only in capability, no server code in the browser build) and fails any visible text that joins values with a separator. An exception needs a `// lint-allow <rule>: <reason>` comment. It then runs Oxlint with the strict Effect and TypeScript rules; an exception there is an `// oxlint-disable-next-line <rule> -- <reason>` comment.

Also useful:

- `pnpm check:effect`: the Effect diagnostics the editor shows, for the whole workspace.
- `pnpm format` and `pnpm format:check`: Oxfmt.
- `pnpm db:generate` in `packages/auth` or `packages/learner-store`: a new migration after a schema change.
- `node --experimental-strip-types scripts/write-generated.ts`: writes `SKILL.md` again after changing `packages/core/src/skill.ts`.
- `pnpm --filter @tutor/design-system run css`: writes `packages/design-system/css/` again after changing its tokens or `src/css.ts`. Commit what it writes.
- `pnpm gallery` and `pnpm gallery:build`: the component gallery, to look at or as a static build in `apps/gallery/dist`.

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
