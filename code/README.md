# Socratic tutor

The hosted tutor: an MCP server on Cloudflare that keeps each learner's courses, checks and reviews.

## Layout

- `packages/domain`: events, skill map, levels, projections (pure).
- `packages/scheduler`: when a skill is reviewed next: FSRS-6, beside the older ladder (1, 3, 7, 14, 30, 60 days).
- `packages/capability`: contracts with scopes, turned into MCP tools and HTTP endpoints.
- `packages/core`: the tools and their handlers, the ports they need, SKILL.md, the MCP registrations and the HTTP API.
- `packages/learner-store`: the Learner Durable Object. One learner's SQLite database, fourteen tables: `learner` (settings and counters), `credentials` (personal tokens), `events`, `enrolments`, `skill_state`, `sessions`, `idempotency`, `rate_buckets`, `diagrams`, `jobs`, `transcript_turns`, `outbox`, `learner_secrets` (their own model key, encrypted) and `grade_corrections`.
- `packages/auth`: signed personal tokens (`stp_…`) and the global D1 directory.
- `packages/course`: shared courses, the corpus engine with search and citation checks, and the starter library (`src/seeds`).
- `packages/agent`: our own tutor agent, the beat writer and the grader.
- `packages/billing`: plans, Stripe, spend limits, the age gate and the export of everything we hold.
- `packages/media`: code morph and narration, on one clock.
- `packages/design-system`: the tokens, and the primitives every surface is built from, with a web and an iOS view of each (a few fields are web only so far).
- `packages/diagram`: Effect Diagram v3 (`@effect-diagram/*` 3.0.0 from npm) integration: Tutor Look, multi-type checking/patching/SVG engine, headless Board, and Effect UI `BoardView`/`DiagramView`.
- `packages/ui`: the components the screens are made of, such as `TodayScreen`, `LevelMeter` and `Reader`. Each has one logic file and a web and an iOS view.
- `packages/client`: what the web, iOS and terminal apps share: queries and commands made from the API's contracts, and each screen's logic without its view.
- `apps/api`: the Worker: `/mcp`, `/api`, live updates, OAuth 2.1, sign-in by magic link, the consent page, the queues for reminders and analytics, and the Workflows for deletion, ingest and the starter library. `src/testing` is the in-memory database and learner objects that its tests, `apps/e2e` and the dev server share.
- `apps/web`: the Effect UI web app. `public/_headers` is its content security policy: a new outside address has to be added there.
- `apps/tui`: the terminal app, `byasking`, on OpenTUI.
- `apps/ios`: the iOS app, on React Native through `@effect/ui-native`.
- `apps/e2e`: the end-to-end tests, and the dev server the web app runs against.
- `apps/gallery`: every component and its variants, on each surface (`pnpm gallery`); how to add one is in `../docs/artifacts/component-gallery.md`.
- `apps/infra`: the Alchemy stack (`dev` and `pr-<n>` stages, alerts).

## Run the checks

```
pnpm install
pnpm typecheck
pnpm test
pnpm lint
```

`pnpm lint` checks layering (no cross-layer imports, no adapters in the pure core, surfaces only in capability, no server code in the browser build) and fails any visible text that joins values with a separator, and any eyebrow: a small or quiet line placed over a heading. An exception needs a `// lint-allow <rule>: <reason>` comment. It then runs Oxlint with the strict Effect and TypeScript rules; an exception there is an `// oxlint-disable-next-line <rule> -- <reason>` comment.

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

`pnpm check:stack` builds the whole stack with a made-up account, as CI does, and passes when it gets as far as asking Cloudflare for the stage's state, where the account is turned away. Run it after changing what the Worker binds: a deploy runs the Worker's setup in Node over Alchemy's own proxies, which no other test does. Then deploy:

```
cd apps/infra && pnpm alchemy deploy alchemy.run.ts --stage dev
```

Run Alchemy through `pnpm alchemy` (the package script), not `pnpm exec alchemy`: the script loads `cloudflare-node-stub.mjs`, without which Node can't import the Workers' code.

Sending to learners' addresses needs the Workers Paid plan; on the Free plan only verified addresses on the account get mail. Under `alchemy dev` the mail is saved as `.eml` files in `.alchemy/local/email` instead of being sent, and the sign-in check is skipped on localhost.

A push to `main` deploys `dev` through `.github/workflows/deploy.yml`, which reads the repo's settings on GitHub instead of `.env` and a profile:

- Secrets it needs: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `ALERT_EMAIL`. The address is a secret because the logs of a public repo show its variables.
- The variable it needs: `TUTOR_DOMAIN`.
- For lessons and drafted courses on our own key: the secret `ANTHROPIC_API_KEY`. Without it the hosted tutor runs only on learners' own keys.
- For the paid plan: the secrets `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, and the variable `STRIPE_PRO_PRICE_ID`.
- With defaults: the variables `SCHEDULER`, `AGENT_MODEL`, `BILLING_FREE_CENTS`, `BILLING_FREE_MONTH_CENTS` and `BILLING_PRO_CAP_CENTS`.

The Cloudflare token and account id come from a stack of their own, `apps/infra/deployToken.run.ts`. Signed in to Cloudflare and to `gh`, run this once, and again after changing what the token may do:

```
cd apps/infra && TUTOR_DOMAIN=example.com pnpm alchemy deploy deployToken.run.ts --stage ci
```

Set the others with `gh secret set NAME` or `gh variable set NAME`, then run the Deploy workflow again.
