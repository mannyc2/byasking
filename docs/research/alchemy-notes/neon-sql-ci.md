# Alchemy v2: Neon, SQL/migrations, GitHub/CI previews, maturity

Research notes for a hosted Socratic tutor service. The service has a Postgres store for skill maps, the evidence log and the review schedule, plus a remote MCP server, a web app, per-PR previews and CI deploys.

- Repo: shallow clone of `alchemy-run/alchemy` at `d0ca98f` (2026-11-30), under `scratchpad/src/alchemy`.
- Paths below are relative to that root. Docs are in `website/src/content/docs/`, and URLs map to `https://alchemy.run/<path-without-.mdx>`.
- Current version: `packages/alchemy/package.json` and `packages/neon/package.json` are both `"version": "2.0.0-beta.87"`. The npm `latest` tag is `2.0.0-beta.87`, published 2026-11-12.

---

## 0. TL;DR

- **Neon is a first-class v2 provider.** `@alchemy.run/neon` covers Project, Branch, Role, Auth, Functions, Buckets, Credentials, Data API, AI Gateway and governance.
  - Branches are copy-on-write. They support `parentBranch`, `parentLsn`/`parentTimestamp`, `initSource: "schema-only"`, `expiresAt` and `protected`.
  - Both Project and Branch take a `migrations` prop, which is applied **at deploy time** from the machine that runs `alchemy deploy`.
- **One migration engine for every database.** It is forward-only, linear and content-hashed, and records history in `__alchemy_migrations`.
  - On Neon, each file runs in its own transaction together with its bookkeeping insert. On D1, files are batched with no transaction.
  - drizzle-kit, Prisma and wrangler histories are adopted automatically, one-way.
  - Two errors guard history: `NonLinearMigrationHistoryError` (a new file sorts before an applied one) and `RewrittenMigrationHistoryError` (an applied file was edited or deleted).
- **Neon pairs with Cloudflare Hyperdrive.** `Hyperdrive.Connection({ origin: branch.origin, dev: branch.pooledOrigin })`: Hyperdrive gets the direct origin because it pools itself; local dev and CI use Neon's pooler.
- **The PR preview pattern** has three parts:
  - A long-lived project owned by a `staging` stage, reached from PR stages with `Neon.Project.ref("app-db", { stage: "staging" })`.
  - A `Neon.Branch` per stage, destroyed with the stage.
  - A `GitHub.Comment` that posts the URL and updates in place.
- **Stage-name inconsistency.** Docs and CI guide use `pr-<n>`. The repo's root `action.yml` deploys PRs as `staging-<n>`. Several examples ref `staging-${stage}` (a staging tier per PR). Pick one convention yourself; details in §3.4.
- **No Vercel provider in v2.** v1 (npm `0.x`, last `0.94.0`) had `vercel/Project` and `ProjectDomain`. v2 also has no clickhouse, coinbase, sentry or upstash. The only Vercel mentions in v2 are OIDC token detection and `@vercel/nft` bundling.
- **Maturity: beta, with heavy churn.**
  - 87 betas since 2026-04-13, about one every 2.7 days at first and roughly weekly now.
  - Most betas since ~beta.62 have a "Breaking Changes" section, often 10–50 entries.
  - beta.84 (2026-10-22) split providers into packages, so `@alchemy.run/neon` only exists since 2026-10-21.
  - Bus factor: about 70% of recent changelog credits go to one person (Sam Goodwin).
  - About 1.7k GitHub stars. Roughly 105K weekly npm downloads, a socket.dev snapshot that also counts v1 users.

---

## 1. Neon provider

### 1.1 Files read
- `website/src/content/docs/neon/what-is-neon.mdx`, `index.mdx`, `setup.mdx`
- `neon/data/{branching,connections,migrations,roles}.mdx`
- `neon/guides/{preview-branches,state-recovery,production-auth,private-networking,drizzle}.mdx`
- `neon/{functions,storage,governance}.mdx`, `neon/tutorial/previews.mdx`
- `packages/neon/src/{Branch,Project,Migrations,Role}.ts` (props and provider diff)
- `cloudflare/data/branch-from-shared-database.mdx`
- `examples/cloudflare-neon-drizzle/**`, `examples/cloudflare-neon-prisma/**`

### 1.2 Resource surface (`packages/neon/src/`)
- **Core DB:** `Project`, `Branch` (with `BranchScope`), `Role`, `PostgresOrigin`, `Migrations`, `Connect`/`ConnectAuth`, `BackendConnection`.
- **Backend services on a branch:**
  - `Function`, `FunctionTrigger`, `BucketEventSource`, `CronEventSource`, `InvokeFunction`
  - `Bucket`, `Object`, `Read/Write/ReadWriteBucket(+Http)`, `Read/WriteObject(+Http)`
  - `Auth`, `AuthTrustedDomain`, `AuthOAuthProvider` (Neon "Managed Better Auth")
  - `DataApi`/`QueryDataApi`, `AIGateway`/`LanguageModel`/`QueryAIGateway`
  - `Credential`/`Credentials`, `CustomDomain`
  - `Website/*`: Vite, Next.js, Astro, Nuxt, SvelteKit, TanStack Start and others, which deploy SSR frameworks as Neon Functions
- **Governance:** `OrganizationApiKey`, `OrganizationMemberRole`, `ProjectMemberRole`, `OrganizationSpendingLimit`, `OrganizationVPCEndpoint`, `ProjectVPCEndpoint`.

### 1.3 Setup and credentials (`neon/setup.mdx`)
- Install `@alchemy.run/neon`. Locally, run `alchemy profile edit --add Neon`; the key is stored at `~/.alchemy/credentials/<profile>/neon-stored.json`.
- In CI, set `NEON_API_KEY` and `CI=true`. Credentials then come from the environment, not a profile. An env `NEON_API_KEY` beats the profile even outside CI.
- Register the provider with `Layer.mergeAll(Cloudflare.providers(), Neon.providers())`.

The setup page has a key-type matrix worth copying:

| Key | Intended use | Boundary |
| --- | --- | --- |
| Personal management key | Deploy with the user's granted access | Inherits that user's permissions |
| Organization management key | Org-wide automation | Broad admin authority |
| Project-restricted organization key | Work within one existing project | Editor access does not include deleting the project; unsuitable for a stack that owns that lifecycle |
| Branch service credential (`Neon.Credential`) | Runtime storage or AI access | Separate from management keys |

Design implication: PR jobs only create and destroy branches in an existing project, so they can use a **project-restricted** org key. The stage that owns the project needs a broader key.

- `orgId` on `Neon.Project` selects an org project.
- Region change means replacement. The default region is `aws-us-east-1`. Project `pgVersion` defaults to 17 and is immutable.
- Other Project props: `historyRetentionSeconds`, `enableLogicalReplication` (one-way), `defaultBranchName`, `roleName`, `databaseName`, `migrations`, `importFiles`.

### 1.4 Branches (`neon/data/branching.mdx`, `Branch.ts`)
```typescript
const project = yield* Neon.Project("my-project");
const dev = yield* Neon.Branch("dev-branch", { project });
```
- **Name:** with no `name`, the branch gets a unique name from app, stage and logical id, so `pr-147` and `pr-148` never collide.
- **`parentBranch`:** a `Branch` resource, `{ branchId }` or `{ name }`. It defaults to the project's default branch.
- **Fork point:**
  - `parentLsn` or `parentTimestamp` sets a point-in-time fork.
  - `initSource: "schema-only" | "parent-data"` picks schema only or schema plus data; the default is `parent-data`.
  - All of these are fixed at creation. Changing one means replacement.
  - From the `Branch.ts` diff: "A fork point only known at apply time cannot be proven unchanged... so an update would silently keep the old data", so an unresolved fork input forces replacement.
- **`expiresAt`:** an RFC-3339 time at which Neon itself deletes the branch. It is mutable.
- **`protected: true`:** blocks deletion and mutation.
- **`endpoints`:** exactly one `read_write` endpoint is required. `autoscalingLimitMinCu`/`MaxCu` and `suspendTimeoutSeconds` are configurable.
```typescript
endpoints: [{ type: "read_write", autoscalingLimitMinCu: 0.25, autoscalingLimitMaxCu: 2, suspendTimeoutSeconds: 300 }, { type: "read_only" }]
```
- **Outputs:** `branchId`, `branchName`, `projectId`, `parentBranchId`, `databaseName`, `roleName`, `connectionUri`, `pooledConnectionUri`, `origin`, `pooledOrigin`, `migrationsDir`, `migrationsTable`, `migrationsHashes`, `importHashes`. Stables are `branchId` and `projectId`.
- **Adoption:** a branch with the same name that Alchemy doesn't own fails with "requires explicit adoption".

### 1.5 Connections (`neon/data/connections.mdx`)
Project and Branch both expose `connectionUri` (direct), `pooledConnectionUri` (pgbouncer), `origin` and `pooledOrigin`:
```typescript
type PostgresOrigin = { scheme: "postgres"|"postgresql"|"mysql"; host: string; port: number; database: string; user: string; password: Redacted.Redacted<string> };
```
The rule: **direct behind Hyperdrive, pooled for everyone else.**
```typescript
const hyperdrive = yield* Cloudflare.Hyperdrive.Connection("app-hyperdrive", {
  origin: branch.origin, //    direct — Hyperdrive does the pooling
  dev: branch.pooledOrigin, // local dev bypasses Hyperdrive
});
```
"`alchemy dev` doesn't create a Hyperdrive config at all — the local Worker connects to the database directly." CI jobs, containers and `psql` should get `pooledConnectionUri`.

### 1.6 Roles (`neon/data/roles.mdx`)
- `Neon.Role("App", { branch })` gives a generated name like `myapp_app_dev_x7k2...` and a stable `Redacted` password.
- **Caution:** "Every role has the same access as the owner. It can read and write all data, create databases and roles, and bypass row-level security." So Neon roles **do not** provide least privilege. Least privilege needs SQL `GRANT`s and roles created in migrations, or `noLogin` group roles with grants.
- To connect as a role, swap the user and password into the origin:
```typescript
const origin = Output.all(branch.origin, app.roleName, app.password).pipe(
  Output.map(([origin, user, password]) => ({ ...origin, user, password: password! })),
);
```
- `adopt(true)` takes over a console-created role.
- `Neon.Role` was added recently. The changelog shows "Add Neon.Role for Postgres roles on a branch" around beta.83.

### 1.7 Migrations on Neon (`neon/data/migrations.mdx`, `Migrations.ts`, `Branch.ts` doc comment)
- `migrations` accepts a dir, a `Drizzle.Schema` resource or `{ dir, table }`. On a Project it targets the default branch; on a Branch, the branch itself.
- **Inheritance on forks:** "a branch created from a migrated parent already contains the parent's schema — and its tracking table. Point the branch at the same `migrations` directory and only migrations added after the fork are applied."
- **Discovery and change detection:**
  - Files are found recursively and sorted by numeric prefix, then name.
  - SHA-256 hashes go into resource state (`migrationsHashes`). A new or changed file triggers an update; no change skips the step.
- **Tracking table:** `__alchemy_migrations (id SERIAL, hash text, created_at bigint, name text, applied_at timestamptz)`. Older `neon_migrations` tables are upgraded in place.
- **Transactional apply:** "Each pending migration runs inside a transaction together with its bookkeeping INSERT... a failing statement rolls the whole file back and fails the deploy, while migrations that already committed stay applied. Fix the file and re-deploy."
- **`importFiles`:** seed SQL applied after migrations. It is not tracked in the table; it is re-applied when its hash changes, so it must be idempotent.
- **Where it runs:** migrations connect via `pg` from the deploy process (the CI runner) over the **direct** `connectionUri`:
```ts
// packages/neon/src/Migrations.ts
const clientConfig = (connectionUri) => ({
  connectionString: connectionUri.pipe(Redacted.value, stripSslQueryParams),
  ssl: { rejectUnauthorized: false },   // TLS on, but Neon's cert chain is not verified
});
```
  - This is a minor security nit: no certificate verification on the migration connection.
  - Migrations run as the branch owner role from the connection URI.
- **History rules** (Branch.ts JSDoc): "History is forward-only and linear. A new file must sort after every applied one, or the deploy fails with `NonLinearMigrationHistoryError`; an edited or deleted applied file fails with `RewrittenMigrationHistoryError`. Renaming an applied file without changing its contents keeps it applied."

### 1.8 Preview branches guide (`neon/guides/preview-branches.mdx`)
```typescript
const { stage } = yield* Alchemy.Stack;
const project = stage.startsWith("pr-")
  ? yield* Neon.Project.ref("app-db", { stage: "staging" })
  : yield* Neon.Project("app-db", { region: "aws-us-east-1" });
const branch = yield* Neon.Branch("app-branch", { project, migrations: "./migrations", expiresAt: "2026-07-08T00:00:00Z" });
```
- If `staging` hasn't been deployed, planning fails with `InvalidReferenceError`.
- `alchemy destroy --stage pr-147` deletes the branch but not the referenced project ("the PR stage doesn't own `app-db`, so it can't delete it").
- `Resource.ref(id, { stage?, stack? })` is generic (see the `ref:` signature in `packages/alchemy/src/Resource.ts`), so cross-stack refs also work.
- **Variant used by the examples:** `Neon.Project.ref("app-db", { stage: \`staging-${stage}\` })`, so `pr-42` reads from `staging-pr-42`. This gives an isolated database owner per PR, mainly so test runs don't collide.
  - The docs explain it in `cloudflare/data/branch-from-shared-database.mdx`, section "A staging tier per PR".
  - Files: `examples/cloudflare-neon-drizzle/src/Db.ts`, `cloudflare-neon-prisma/src/Db.ts`, `cloudflare-planetscale-*/src/Db.ts`.

### 1.9 Neon tutorial preview (`neon/tutorial/previews.mdx`)
- A companion stack, `alchemy.preview.ts`, takes the parent's `PARENT_PROJECT_ID`, `PARENT_BRANCH_ID` and `PARENT_BUCKET_NAME` as env and forks a child:
```typescript
const branch = yield* Neon.Branch("Preview", { project: { projectId }, parentBranch: { branchId: parentBranchId }, initSource: "parent-data" });
const auth = yield* Neon.Auth("PreviewAuth", { branch, name: "Upload journal preview", allowLocalhost: true }).pipe(Alchemy.AdoptPolicy.adopt());
```
- **Gotchas:**
  - Inherited Functions and triggers are copied but disabled.
  - Custom domains are not inherited.
  - Auth on a forked branch must be adopted with a resource-scoped policy.
  - Each preview branch has a different Auth URL, so OAuth callbacks must be registered per preview.
  - "Never redirect preview sign-ins through production Auth."

### 1.10 Production auth, private networking, state recovery, governance (skim)
- **production-auth:**
  - `Neon.Auth({ branch, name, emailProvider: { type:"standard", host, port, username, password: Config.Redacted("AUTH_SMTP_PASSWORD"), sender_email }, emailAndPassword: { enabled: true, require_email_verification: true }, allowLocalhost: false })`.
  - Also `AuthTrustedDomain` and `AuthOAuthProvider({ provider: "github", clientId, clientSecret })`.
  - Removing a prop is not the same as setting it false: unspecified Auth settings are preserved.
- **private-networking:** `OrganizationVPCEndpoint` and `ProjectVPCEndpoint` only register AWS PrivateLink endpoints with Neon. They don't create AWS endpoints or DNS. Unregistering is irreversible for that endpoint id. This covers Postgres only, not Functions, Auth or storage.
- **state-recovery:**
  - State is part of the deployment. `Redacted` values are serialized into state for recovery, which is not encryption, so state is secret.
  - Reveal-once secrets (`OrganizationApiKey.key`) can't be recovered without state.
  - Don't use stack-wide adopt to "fix" interrupted deploys.
  - Destroy previews before the parent.
  - Disabling Managed Auth preserves the `neon_auth` schema, and re-enabling may be refused.
- **governance:**
  - Resources manage an existing org: member roles (restored on destroy), spending alerts (`OrganizationSpendingLimit({ orgId, spendingLimitCents: 10000 }).pipe(Alchemy.adopt(true))`) and project-restricted API keys (`OrganizationApiKey({ orgId, projectId })`).
  - The original value is captured before mutation and restored on destroy.

### 1.11 Functions and storage (Neon-hosted compute)
- `Neon.Function("Api", { branch, main: "./src/api.ts" })` runs a Node 24 Fetch handler next to the branch, with Neon-injected DB and storage credentials and a public URL.
- The Effect form is a class with `Neon.Connect(yield* Database)` plus `SQL.Postgres({ url: db.connectionString })` and `Neon.ConnectHttp`.
- `BucketEventSource` and `CronEventSource` are HTTP deliveries with "no acknowledgement and no retry".
- Artifacts target Linux ARM64/glibc.
- "A Function's URL is public... a handler that does anything protected checks the caller first."
- Buckets are S3-compatible, branch-scoped and copied with the branch. Credentials cover the branch and its descendants and can't be limited to one bucket.
- **Relevance:** this is an alternative to Workers for hosting the MCP server next to the DB. But these are new Neon services; check region and plan availability first ("Postgres availability does not imply that every backend service is available in the same region").

### 1.12 Neon + Hyperdrive examples
`examples/cloudflare-neon-drizzle/src/Db.ts`:
```typescript
export const NeonDb = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  const schema = yield* Drizzle.Schema("app-schema", { schema: "./src/schema.ts", out: "./migrations" });
  const project = stage.startsWith("pr-")
    ? yield* Neon.Project.ref("app-db", { stage: `staging-${stage}` })
    : yield* Neon.Project("app-db", { region: "aws-us-east-1" });
  const branch = yield* Neon.Branch("app-branch", { project, migrations: schema });
  return { project, branch, schema };
});
export const Hyperdrive = Effect.gen(function* () {
  const { branch } = yield* NeonDb;
  return yield* Cloudflare.Hyperdrive.Connection("app-hyperdrive", { origin: branch.origin });
});
```
`src/Api.ts` uses an Effect Worker:
```typescript
const conn = yield* Cloudflare.Hyperdrive.Connect(Hyperdrive);
const db = yield* Drizzle.Postgres(conn.connectionString, { relations });
// ... .pipe(Effect.provide(Layer.mergeAll(Cloudflare.Hyperdrive.ConnectBinding)))
```
- The Stack uses `providers: Layer.mergeAll(Cloudflare.providers(), Drizzle.providers(), Neon.providers())` and `state: Alchemy.localState()`.
- `cloudflare-neon-prisma` follows the same shape, with `Prisma.Contract` and `Prisma.Migrate({ url: branch.connectionUri, contract })`. Its Hyperdrive sets `caching: { disabled: true }`.
- Prisma ORM v8 requires Postgres 17+ and is an RC.

---

## 2. SQL: Effect SQL, Drizzle, Prisma, migrations

### 2.1 Files read
- `sql/{index,what-is-sql}.mdx`
- `sql/effect-sql/{postgres,d1,lifecycle,migrations}.mdx`
- `sql/drizzle/{postgres,d1,migrations}.mdx`, `sql/prisma/migrations.mdx` (head)
- `cloudflare/data/d1.mdx` (migration section), `packages/drizzle/src/Schema.ts` (head)
- Packages: `packages/sql/src` (`Postgres.ts`, `PostgresDriver.ts`, `Migrations/`, `SqlFile.ts`, `SQLite.ts`, `MySQL.ts`) and `packages/drizzle/src` (`Postgres.ts`, `D1.ts`, `Cloudflare.ts`, `LibSQL.ts`, `MySQL.ts`, `Schema.ts`)

### 2.2 Concepts (`sql/what-is-sql.mdx`)
- "You declare the database, its schema changes are applied on deploy, and a client in your code queries it over a connection that lasts one request."
- Migrations apply "after the database is ready and before anything that uses it". So in the deploy graph, schema changes land **before** the new Worker version is deployed. The old Worker version serves traffic against the new schema in the meantime, which means migrations should be backward-compatible (expand/contract).
- "A deploy applies what's committed, never what it generated on the spot." The exception is the optional `Drizzle.Schema` resource; see §2.6.

### 2.3 Effect SQL Postgres (`sql/effect-sql/postgres.mdx`)
```typescript
import * as SQL from "@alchemy.run/sql/Postgres";
const sql = yield* SQL.Postgres({ url: connectionString });   // Redacted or Effect<Redacted>
const user = yield* sql`SELECT * FROM users WHERE id = ${id}`;
yield* sql`INSERT INTO users ${sql.insert({ name, email })}`;
yield* sql.withTransaction(Effect.gen(function* () { /* ... */ }));
// generic service:
const users = yield* makeUsers.pipe(Effect.provide(SQL.PostgresLayer({ url: connectionString })));
```
Failures are a typed `SqlError`. Deps: `@alchemy.run/sql @effect/sql-pg`.

### 2.4 Lifecycle (`sql/effect-sql/lifecycle.mdx`)
- Construction is lazy, so no connection is opened at init. The first query in an execution scope builds the pool, and scope close finalizes it.
- No global pool: on workerd, sockets belong to the request's I/O context. Hyperdrive provides cross-request pooling.
- `Effect.scoped` narrows the boundary. Lambda and servers need an explicit scope per unit of work.
- "Merely constructing a client during plan or deploy does not connect; migration resources connect separately when applying migrations."

### 2.5 D1 (`sql/effect-sql/d1.mdx`, `sql/drizzle/d1.mdx`, `cloudflare/data/d1.mdx`)
- `Cloudflare.D1.Database("app-db", { migrations: "./migrations", readReplication: { mode: "auto" }, primaryLocationHint, jurisdiction })`.
- Clients: `SQL.D1(d1)` from `@alchemy.run/cloudflare/D1/SQL`, or `Drizzle.D1(d1, { relations })`, over `Cloudflare.D1.QueryDatabase(Database)` plus `QueryDatabaseBinding`.
- **No session transactions.** `sql.withTransaction` and streaming are unavailable; use `d1.batch([...])` for atomic multi-statement writes.
- D1 migrations are batched over HTTP with no transactions (table in `effect-sql/migrations.mdx`). Read replicas lag, so read-your-writes needs the sessions API via `raw`.
- `alchemy dev` uses miniflare's local D1.
- **No branching.** A per-PR D1 is a fresh empty database that replays every migration, with no copy of staging data.

### 2.6 Drizzle (`sql/drizzle/*.mdx`)
- Versions: `drizzle-orm@1.0.0-rc.5` and `drizzle-kit@1.0.0-rc.5`. That is a release candidate, which is a risk.
- **Recommended flow:**
  1. Run `drizzle-kit generate`.
  2. Review `git diff --cached`.
  3. Commit `migration.sql` together with `snapshot.json`.
  4. Point the DB resource at the dir. "CI should deploy the committed files, not generate a new migration history."
- **Optional `Drizzle.Schema` resource** (`packages/drizzle/src/Schema.ts`): it runs drizzle-kit generate during deploy and feeds the DB resource ("1. Drizzle.Schema regenerates pending migration SQL files. 2. Neon.Branch ... applies"). It handles rename-or-create hints via `Interaction`. The examples use it; the docs say it is optional.
  - **For the tutor:** don't generate during CI deploys. Commit the SQL.
- Merge conflicts: drizzle-kit names migrations by timestamp, so an older-named migration merged second fails with `NonLinearMigrationHistoryError`. Fix with `git mv drizzle/20260919000000_add_tags drizzle/20260921000000_add_tags`; renames with identical content keep their applied status.
- Durable Object SQLite migrations: `Cloudflare.SqlMigrations("./drizzle")` at construction, then `Drizzle.DurableObject({ migrations, relations })` at activation, applied per instance.
- "Destroy never deletes migrations."
- **Caution:** `sql/drizzle/postgres.mdx` says "`alchemy deploy` does not replace an existing `drizzle-kit migrate` workflow". You must choose one migration owner per database. Adoption from `__drizzle_migrations` is one-way.

### 2.7 Migration engine contract (`sql/effect-sql/migrations.mdx`), shared by D1, Neon, PlanetScale, Fly PG, Aurora, DSQL, Cloud SQL and others
- The same `migrations` prop works on `Cloudflare.D1.Database`, `Neon.Project`, `Neon.Branch`, `Fly.Postgres` and PlanetScale databases and branches.
- Ordering, hashing and the history rules are the same as in §1.7.
- **Adoption:** on first deploy it finds `__drizzle_migrations` (in schema `drizzle` on PG), `_prisma_migrations` or `d1_migrations`. It copies history into `__alchemy_migrations` and freezes the old table.
  - An orphan row fails with `MigrationHistoryConflictError`.
  - A failed Prisma migration blocks adoption.
- A rename-safe example from the docs:
```text
0004_tags.sql applied, file gone  ┐
0006_tags.sql, same sha256        ┘→ row renamed to 0006_tags.sql, nothing runs
```
- A preview database that ran `0004_tags.sql` but never `0005_users.sql` fails with NonLinear: "It really did run them in a different order than a fresh database would. **Recreate it.**" This directly affects preview branches. Mitigation: destroy and redeploy the preview stage.
- Changelog context: beta.85 "Refuse out-of-order migrations and keep renamed ones applied", which is a recent behaviour change. beta.84: "Check the ledger before resending a failed migration batch" (D1).

### 2.8 Prisma ORM v8 (`sql/prisma/migrations.mdx`)
- `Prisma.Contract` runs `prisma contract emit` and `prisma migration plan` when the contract drifts.
- `Prisma.Migrate({ url, contract })` applies graph-ordered "migration packages" tracked by a `prisma_contract.marker` row.
- "A deploy can plan and apply a new package in the same run". So unreviewed migrations can run unless you plan and commit locally.
- Requires PG 17+. RC caveats.

---

## 3. GitHub provider, CI and PR previews

### 3.1 Files read
- `github/{what-is-github,setup,actions-config,events,repository}.mdx`
- `packages/github/src/{Env,Comment}.ts` and the package listing
- `environments/{ci,stages}.mdx`, root `action.yml`, `README.md`, `state-store/index.mdx`
- `examples/cloudflare-preview-benchmark/README.md`

### 3.2 GitHub provider surface (`packages/github/src`)
- **Resources:** `Repository`, `Environment`, `Secret`/`Secrets`, `Variable`/`Variables`, `Webhook`, `Comment`, `BranchProtection`, `Ruleset`, `Collaborator`, `TeamAccess`, `Label`, `Milestone`, `Issue`, `PullRequest`, `Release`, `WikiPage`, `PersonalAccessToken`.
- **Runtime bindings** (Http and Local variants): `CreateIssue`, `CreateIssueComment`, `CreatePullRequest`, `CreatePullRequestReview`, `GetIssue`, `GetPullRequest`, `ListIssues`, `ListPullRequests`, `ListPullRequestFiles`, `MergePullRequest`, `SearchIssues` and others.
- **Event source:** `RepositoryEventSource(Live)`, `consumeRepositoryEvents`. These are Cloudflare-only today ("only Cloudflare Workers are" a `WebhookHost`).
- **Credentials** (`github/setup.mdx`):
  - Profile options: the `gh` CLI (recommended) or a stored PAT.
  - In CI (`CI=true`), it reads `GITHUB_ACCESS_TOKEN` or `GITHUB_TOKEN`.
  - `GitHub.fromToken`, `fromEnv` and `fromApp({ appId, privateKey, installationId })` are also available. GHES and data residency are supported via `baseUrl`.
  - Scopes: `repo`, `workflow` (for secrets and variables), and `delete_repo` only for `destroy()` on repos.
- **Repository:** adopts an existing repo by name without failing. The default removal policy is **retain**; deletion needs `.pipe(destroy())`.
- **Secret:** libsodium-encrypted client-side, re-uploaded on every deploy (it can't be diffed). Can be scoped with `environment`.
- **Variable:** diffed against the live value.
- **Environment:** reviewers, `waitTimer`, `preventSelfReview`, `deploymentBranchPolicy`.
```typescript
const production = yield* GitHub.Environment("production", { owner: "my-org", repository: "my-repo", name: "production",
  waitTimer: 30, preventSelfReview: true, reviewers: { users: ["release-manager"], teams: ["platform"] },
  deploymentBranchPolicy: { customBranchPolicies: ["main", "release/*"] } });
yield* GitHub.Secret("deploy-key", { owner: "my-org", repository: "my-repo", environment: production, name: "DEPLOY_KEY", value: Redacted.make("...") });
```
- **"Credentials as code"** (`environments/ci.mdx`):
  - A `stacks/github.ts` is deployed once locally with `--profile admin`.
  - It mints `Cloudflare.ApiToken.AccountApiToken` (or an AWS OIDC role) and writes `GitHub.Secret`/`Variable`.
  - The Cloudflare token needs `Secrets Store Write` if you use `Cloudflare.state()`, because the state store's bearer token lives in the Secrets Store and is read via an edge-preview worker binding.

### 3.3 `GitHub.Comment` and `GitHubEnv` (`packages/github/src/Env.ts`, `Comment.ts`)
- `GitHubEnv` is a `Config` that resolves to `undefined` outside Actions. Inside, it reads `GITHUB_SHA`, `GITHUB_REPOSITORY_OWNER`, `GITHUB_REPOSITORY` and **`PULL_REQUEST`**, which the workflow must export.
- `Comment` has `{ owner, repository, issueNumber, body, allowDelete?: false }`. With a stable logical id it updates in place. **It is not deleted on destroy by default** ("comments are never deleted to preserve discussion history").
```typescript
const github = yield* GitHub.GitHubEnv;
if (github?.pr) {
  yield* GitHub.Comment("preview-comment", { owner: github.owner, repository: github.repository, issueNumber: github.pr,
    body: Output.interpolate`## Preview Deployed\n**URL:** ${app.url}\nBuilt from commit ${github.sha.slice(0, 7)}` });
}
```

### 3.4 Two official PR-preview flows, and they differ
**(a) The CI guide** (`environments/ci.mdx`) has a hand-written workflow:
- Triggers: `push: [main]` and `pull_request: [opened, reopened, synchronize, closed]`.
- `concurrency: { group: deploy-${{ github.ref }}, cancel-in-progress: false }`.
- `STAGE: ${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.number) || (github.ref == 'refs/heads/main' && 'prod' || github.ref_name) }}`.
- The deploy job (when not closed) runs `alchemy deploy --stage $STAGE` with `PULL_REQUEST`, `GITHUB_SHA` and `GITHUB_TOKEN`, and has `pull-requests: write`.
- The cleanup job (when the PR is closed) has a "Safety Check" that refuses to destroy `prod`, then runs `alchemy destroy --stage $STAGE`.
- The guide recommends `alchemy provider check-env` as a preflight. It prints `ok Cloudflare` / `MISSING AWS: ...` and exits 1.

**(b) The root composite action** (`action.yml`, `uses: alchemy-run/alchemy@main`):
- Resolves `stage=staging-$PR_NUMBER` for `pull_request` events and `action=destroy` when `closed`. Otherwise it deploys.
- On push to `main-branch` (default `main`) it uses `stage=prod`. Anything else is skipped.
- Runs `alchemy deploy --stage "$STAGE" --yes` or `alchemy destroy --stage "$STAGE" --yes` with `PULL_REQUEST` exported.
- Inputs: `working-directory`, `main-branch`. Outputs: `action`, `stage`, `pull-request`.
- "The workflow must install the `alchemy` CLI before this action runs." (README)
- It is pinned to `@main` in the README, with no version tags, which is a supply-chain and stability concern.

**Conflict:** `stages.mdx` lists `pr-<n>` as the per-PR convention, and the Neon guide keys on `stage.startsWith("pr-")`. The root action produces `staging-<n>`, which would **not** match `startsWith("pr-")`. Each PR would then take the "create a whole Neon.Project" path, or match a `staging` check by accident.
- **Recommendation:** write your own workflow, flow (a), with `pr-<n>`.
- If you use the action, key DB logic on `/^staging-\d+$/`, and don't name the long-lived owner stage `staging`.

Other notes:
- Stage names must match `[a-z0-9][-_a-z0-9]*`. Default stages are `live_$USER` (deploy), `dev_$USER` (dev) and `test_$USER` (tests).
- Physical names embed the stage, for example `myapp-pr_147-photos-9b2c`.
- **State:** CI needs remote state.
  - Options: `Cloudflare.state()` (a Worker plus a Durable Object with SQLite, with the token and encryption key in Secrets Store), `AWS.state()` (DynamoDB is the default since beta.85; S3 migration exists), `GCP.state()` (GCS) or custom.
  - Leases per stack and stage exist ("Lease the S3 state store per stack and stage", "Release a stack's state lease after each harness deploy/destroy").
  - In CI, a missing or outdated state store fails unless `--yes` is passed (beta.84).
- **Benchmark:** `cloudflare-preview-benchmark` (R2 plus KV plus Worker) gives deploy ≈11.6s, test 4.5s and destroy 3.8s for a whole preview lifecycle. That is the vendor's own number.
- **Fork PRs** get no secrets on `pull_request`, so previews only work for same-repo branches. That is standard GitHub behaviour.

---

## 4. git and command packages (skim)

- **`@alchemy.run/git`** (`website/src/content/docs/git/**`) is **not** a GitHub client. It is "a pluggable, embeddable, self-hostable git server" on Cloudflare Workers, Durable Objects and R2 (or S3).
  - It serves smart HTTP, a typed REST plane with pull requests and a GitHub-REST-v3-compatible API for `gh` and Octokit.
  - The graph is built from Layers: `Git.ApiLive`, `ApiHandlersLive`, `ReposDurableObject`, `RegistryDurableObject` (or D1), `HasherInline`/Worker Loader/Lambda, and `BlobStoreR2`/`BlobStoreS3`.
  - It is irrelevant to the tutor unless you want to host learner artifacts as git repos.
- **Command** (`alchemy/Command`, `website/src/content/docs/command/**`) runs local processes as resources:
  - `Command.Build({ command, cwd, outdir })` is memoized by content hash.
  - `Command.Exec({ command, env })` runs for side effects and re-runs when the command, env or memoized files change, for example when a recreated database gets a new URL.
  - `Command.Dev` runs only under `alchemy dev`.
  - It is already merged into `Cloudflare.providers()` and `AWS.providers()`.
  - Relevance: a web-app build step, or an escape hatch like `Command.Exec("migrate", { command: "...", env: { DATABASE_URL } })` if you keep an external migration tool. "Deleting an Exec never reverses its side effects."

---

## 5. Vercel, v1 → v2 migration, versions

### 5.1 Vercel in v2: none
- `grep -ril vercel` over `packages/`, `website/` and `examples/` finds only:
  - `@vercel/nft`, an optional peer for Website bundling on Neon and Prisma (changelog: "Move @vercel/nft to optional peer dependencies").
  - Vercel OIDC token detection in `packages/alchemy/src/Auth/OidcToken.ts` (`VERCEL_OIDC_TOKEN`, used by Doppler and other auth).
  - Vercel as an OAuth sign-in provider in Neon Auth docs.
  - Next.js and Nuxt framework adapters.
- **No `@alchemy.run/vercel` package** exists.
- **v1 had one:** `alchemy@0.93.12` tarball contents include `src/vercel/{api,index,project,project-domain}.ts`, exporting `Project` and `ProjectDomain`, which manage env vars on the project. See https://v1.alchemy.run/providers/vercel/project/.
- v1 provider directories in 0.93.12: aws, clickhouse, cloudflare, coinbase, dns, docker, esbuild, fs, github, neon, os, planetscale, prisma-postgres, random, sentry, state, stripe, upstash, vercel.
- **Not in v2's `packages/`:** vercel, clickhouse, coinbase, sentry, upstash. dns and random are not separate packages either.
- **New in v2:** aws (far larger), gcp, fly, hetzner, railway, kubernetes, docker, digitalocean, turso, convex, axiom, doppler, infisical, 1password, modal, e2b, daytona, archil, rivet, effect-cluster, better-auth, acme, domain, git, ai and others.
- **Implication:** if the web app should run on Vercel, Alchemy v2 can't manage it. Use Cloudflare Workers via `Cloudflare.Website` with Vite, Next (vinext), TanStack and others, or Neon, Fly or Railway Websites.

### 5.2 `migrating-from-v1.mdx` (read in full)
- **Programming model:** v1 `await alchemy("my-app")` plus top-level `await Resource(...)` plus `await app.finalize()` became v2 `export default Alchemy.Stack(name, { providers, state }, Effect.gen(...))` with `yield*`, and no `finalize`.
- **One package per provider:** `alchemy@latest @alchemy.run/cloudflare@latest effect @effect/platform-bun @effect/platform-node`.
- **Renames:** `entrypoint` became `main`. `bindings: { KEY: resource }` became `env: { Key: resource }` (async style) or `yield* Binding(ref)` (Effect style).
- **Async handlers keep working:** `Cloudflare.InferEnv<typeof Worker>` types `env`. Recommended path: move infra to v2 first and adopt Effect at runtime later.
- **State is not compatible.** v2 starts empty.
  - Migrate by pinning physical names to v1's `{app}-{id}-{stage}` (Worker names lowercased, nested scopes inserted).
  - Then run `alchemy deploy --adopt`, which takes over resources it can't prove it owns.
  - Never run `destroy` in the v1 project afterwards; delete the v1 state instead.
- **Versioning confusion:** "v1" is the npm `0.x` line (0.10.0 in Apr 2025 to 0.93.x to **0.94.0 on 2026-08-01**); its docs are at v1.alchemy.run. "v2" is `2.0.0-beta.N`. There is no 1.0.0. The v1 code seems to live at `alchemy-run/alchemy-async`, an Algolia docsearch entry "Alchemy Async".

### 5.3 Release cadence (npm registry `time`)
| version | published |
| --- | --- |
| 2.0.0-beta.1 | 2026-04-13 |
| 2.0.0-beta.64 | 2026-07-22 |
| 2.0.0-beta.72 (`next` tag, stale) | 2026-08-12 |
| 2.0.0-beta.80 | 2026-10-02 |
| 2.0.0-beta.84 (package split) | 2026-10-24 (blog dated 10-22) |
| 2.0.0-beta.85 | 2026-11-02 |
| 2.0.0-beta.86 | 2026-11-12 |
| 2.0.0-beta.87 (latest) | 2026-11-12 |

- That is 87 betas in about 7.5 months. Recent releases come every 1–2 weeks, and beta.87 was "162 pull requests from 26 contributors".
- `@alchemy.run/neon` was first published **2026-10-21**.
- Changelog sections with "Breaking Changes": beta.62, 64, 66, 68, 71, 73, 75, 77, 78, 80, 82, 83, 84, 85, 86. beta.86 had about 52 entries and beta.85 about 51.

---

## 6. Maturity, comparison, risks

### 6.1 Signals
- README: "**alchemy** v2 is in beta. Expect breaking changes."
- **GitHub:** about **1.7k stars**, 241 forks, ~229 open issues and ~188 open PRs (github.com page fetched 2026-11-30). The repo appears to have been re-created as `alchemy-run/alchemy` (ecosyste.ms: created 2025-01-17, 1,506 stars at its snapshot).
- **npm:** about **105K weekly downloads** for `alchemy` (socket.dev page, snapshot date unclear). This mixes v1 `0.x` and v2 users; api.npmjs.org was blocked from this sandbox.
- npm maintainers: `sam-goodwin`, `blankparticle`, `pear-alchemy`.
- **Changelog credit counts for beta.83–87:** Sam Goodwin (with "sam") about 567, Rahul Mishra 61, BlankParticle 38, Taras Kornichuk 27, Dan van der Merwe 22, Bjorn Pagen 18, Michael K 14, and others. That points to a **high bus factor**: one person is the dominant author. AI agents are used heavily (AGENTS.md, CLAUDE.md, `.claude`, "contributors and their agents").
- CI is sponsored by Blacksmith. The license is Apache-2.0.
- The SDK layer is "distilled", their own generated cloud SDKs (`@distilled.cloud/*`, 86 packages). Alchemy doesn't use official SDKs or Terraform providers. This means full control, but also an in-house generated SDK surface to trust.

### 6.2 Vendor comparison page (`website/src/pages/compare.astro`)
Alchemy is compared with SST, Pulumi, Terraform and AWS CDK:

| | Alchemy | SST | Pulumi | Terraform | CDK |
| --- | --- | --- | --- | --- | --- |
| Language | TS + Effect | TS + Go | TS, Py, Go, C#, Java | HCL | TS, Py, Java, C#, Go |
| Built on | pure TS | Pulumi, mostly bridged TF providers | Go engine, bridged TF providers | Go core plus plugins | CloudFormation |
| Infra and app code together | yes | no | no | no | no |
| Permissions | derived from bindings | granted by link | unenforced | unenforced | `grant*()` |
| Runs locally | emulated | no | no | no | no |
| Tests against real infra | yes (bun test or Vitest) | no | no | no | no |

This is vendor marketing. SST does have `sst dev`, and "no" there is arguable.

### 6.3 Third-party commentary
- AWS Fundamentals (May 2025, the v1 era), https://awsfundamentals.com/blog/alchemy-reimagining-iac. Pros: pure ESM TS, direct HTTPS API calls, no Go engine, easy custom resources. Con: "still early in its journey", with no adoption or production case studies.
- No independent v2 reviews or head-to-head comparisons turned up. Mainstream 2026 "SST alternatives" and IaC comparisons (encore.dev, pkgpulse, dzone) don't mention Alchemy. Mindshare is mostly in the Effect and Cloudflare communities.

### 6.4 Risks for the tutor
1. **Beta churn.** Breaking changes land in most releases, including package moves, API renames, CLI command moves and migration-engine rules. Pin exact versions of `alchemy` and every `@alchemy.run/*` package (all move in lockstep), and upgrade deliberately.
2. **Bus factor.** One primary maintainer, plus a self-built SDK layer (distilled).
3. **State format.**
   - v1 to v2 was a clean break, so another break before 2.0 GA is plausible.
   - State holds Redacted secrets in recoverable form.
   - `OrganizationApiKey` is reveal-once.
   - Losing state means manual recovery, with no `import` beyond adopt-by-name.
   - Back up the state store.
4. **Provider gaps.**
   - No Vercel.
   - The GitHub event source is Cloudflare-only.
   - Neon Functions, Buckets and Auth are new Neon products with region and plan gating.
   - Neon Roles are all owner-equivalent.
5. **Root GitHub action.** Pinned to `@main`, with the `staging-N` vs `pr-N` naming mismatch.
6. **ORM RCs.** Drizzle 1.0.0-rc.5 and Prisma ORM v8 are both pre-release.
7. **Migration connection.** `ssl.rejectUnauthorized: false`.

---

## 7. Mapping to the tutor

### 7.1 Neon vs D1: recommend **Neon** (via Hyperdrive if compute is on Workers)
- **Data shape:** skill maps (per learner × skill, with levels 0–5), an append-only evidence log, and a review schedule (due dates, intervals, ease). This is relational, with time-indexed queries like `WHERE due_at <= now() ORDER BY due_at`. Postgres features help: partial indexes, `jsonb` for evidence payloads, `FOR UPDATE SKIP LOCKED` for schedule workers, RLS if multi-tenant, real transactions.
- **D1 drawbacks:** no session transactions (batch only), migrations not transactional, a single-writer primary, read-replica lag, and **no branching**, so previews replay migrations on an empty DB with no realistic data. D1's advantages are zero ops, no Hyperdrive, local miniflare and the cheapest option. It would be fine for a toy, but the review schedule needs transactional update-then-reschedule.
- **Neon's branching** maps exactly onto per-PR previews, with CoW in seconds and scale-to-zero for idle previews. `expiresAt` covers stragglers.
- **Plan limits** (neon.com/pricing, fetched 2026-11-30):
  - Free: 10 branches per project, blocked beyond that. 100 CU-h per project. 6h PITR.
  - Launch: 10 included, then $1.50 per branch-month. PITR up to 7 days.
  - Scale: 25 included. PITR up to 30 days.
  - Use **Launch or Scale for prod**, with point-in-time restore for the evidence log.
- **Effect-SQL path:** `SQL.Postgres` / `SQL.PostgresLayer` via `Cloudflare.Hyperdrive.Connect(Hyperdrive)` in a Worker. Local dev uses `pooledOrigin`.
- **Hyperdrive caching:** consider `caching: { disabled: true }`, as in the Prisma example, at least for schedule and evidence paths, to avoid stale reads.

### 7.2 Branch-per-PR preview DB design
Separate **prod** and **non-prod** Neon projects so preview branches can never contain learner PII.

```text
Neon project tutor-prod     (owned by stage "prod", RemovalPolicy.protect(), PITR 7–30d)
  └─ default branch "main"  ← prod app via Hyperdrive(origin)
Neon project tutor-nonprod  (owned by stage "staging")
  └─ default branch "main"  ← migrations + importFiles seed (synthetic learners) ← staging app
       ├─ pr-123 branch     (stage pr-123: Neon.Branch, CoW, migrations, expiresAt now+7d)
       └─ pr-124 branch
```

```typescript
// src/Db.ts — sketch
import * as Alchemy from "alchemy";
import * as RemovalPolicy from "alchemy/RemovalPolicy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Neon from "@alchemy.run/neon";
import * as Effect from "effect/Effect";

const MIGRATIONS = "./migrations";           // committed drizzle-kit or hand-written SQL

export const Database = Effect.gen(function* () {
  const { stage } = yield* Alchemy.Stack;
  if (stage === "prod") {
    return yield* Neon.Project("tutor-prod", {
      region: "aws-us-east-2", orgId: "org-…", historyRetentionSeconds: 7 * 86400,
      migrations: MIGRATIONS,
    }).pipe(RemovalPolicy.protect());
  }
  if (stage === "staging") {
    return yield* Neon.Project("tutor-nonprod", {
      region: "aws-us-east-2", migrations: MIGRATIONS,
      importFiles: ["./seed/synthetic-learners.sql"],   // idempotent (ON CONFLICT DO NOTHING)
    });
  }
  // pr-<n>, live_<user>, dev_<user>, test_<user>
  const project = yield* Neon.Project.ref("tutor-nonprod", { stage: "staging" });
  return yield* Neon.Branch("app-branch", {
    project,
    migrations: MIGRATIONS,          // only migrations added after the fork run here
    expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),  // mutable; bumped each deploy
    endpoints: [{ type: "read_write", autoscalingLimitMinCu: 0.25, autoscalingLimitMaxCu: 1, suspendTimeoutSeconds: 300 }],
  });
});

export const Hyperdrive = Effect.gen(function* () {
  const db = yield* Database;           // Project and Branch both expose origin/pooledOrigin
  return yield* Cloudflare.Hyperdrive.Connection("tutor-hyperdrive", {
    origin: db.origin, dev: db.pooledOrigin, caching: { disabled: true },
  });
});
```

Notes on the sketch:
- **Prod and staging use the project's default branch directly**, not a child branch, so the root branch stays the billed and restorable primary.
  - `Project` and `Branch` both expose `origin` and `pooledOrigin`, but `RemovalPolicy.protect()` and the return types need checking against the real API.
  - The docs' own pattern always creates a child branch, even in the owner stage. The alternative is to keep `Neon.Branch` in every stage for symmetry.
- **`expiresAt` on every deploy** changes the input, so each deploy is an in-place branch update. That's cheap and acceptable. The other option is a fixed TTL plus a nightly sweeper.
- **Branch quota:** 10 per project on Launch, so open PRs plus `live_*`/`dev_*` branches count. The Scale plan or $1.50 per extra branch-month removes the hard cap.
- **Optional forks:** for prod-shaped debugging, fork a short-lived, protected branch from prod using `initSource: "schema-only"` or a `parentTimestamp`, never `parent-data`, in previews.
- **Preview deploys need `staging` to exist first**; otherwise you get `InvalidReferenceError`. Bootstrap `staging` once (manually or on main push before PR use).
- **Teardown order:** `alchemy destroy --stage pr-N` removes the branch, Hyperdrive and Worker, but leaves the project and the PR comment.
- **Auth:** if you use Neon Auth or OAuth, each preview has a distinct Auth URL. For previews, prefer email magic links or a dev auth bypass over registering an OAuth callback per PR.

### 7.3 Migration strategy
1. **Tooling:** author the schema with Drizzle `pg-core` and commit generated SQL with `drizzle-kit generate`. Alternatively, hand-write SQL with Effect SQL queries. Do **not** use `Drizzle.Schema` or `Prisma.Contract` auto-generation in CI. Alchemy (`migrations: "./migrations"`) is the **only** migration owner; don't also run `drizzle-kit migrate`.
2. **Deploy-time apply:** migrations run when the `Neon.Project`/`Neon.Branch` resource is reconciled, before Hyperdrive and the Workers that depend on it. Each file runs in its own transaction plus a tracking row. A failure stops the deploy and the old code keeps serving.
3. **Expand/contract:** the old Worker runs against the new schema briefly, and there are no down migrations.
   - Expand: add a nullable column or a new table, backfill in a separate file or job, then switch code.
   - Contract: drop or rename in a later PR, after the code no longer reads it.
   - Use `CREATE INDEX CONCURRENTLY` in its own file. It can't run inside a transaction, so verify the engine's behaviour; it may need a non-transactional escape via `Command.Exec` or manual run.
4. **Linear history in CI:** add a check job that fails a PR when any new migration file sorts before the newest file on `main`. Its fix is `git mv` to rename. This avoids `NonLinearMigrationHistoryError` on prod and staging after merge.
   - When a PR's preview branch has already applied a file that main now precedes, destroy and redeploy that preview stage. The docs say "Recreate it".
5. **Never edit applied files.** `RewrittenMigrationHistoryError` blocks it. Fix forward with a new file.
6. **Seeds:** `importFiles` on the non-prod project only, idempotent.
7. **Least privilege:** Neon roles are owner-equivalent. If the MCP server needs restricted access (for example, append-only on `evidence_log`), create a `NOLOGIN` role and grants in a migration and connect as a login role granted to it. Verify Neon's `neon_superuser` semantics first; per the docs caution, Neon-API-created roles bypass RLS.
8. **Backups:** Neon PITR on prod; with `historyRetentionSeconds`, a migration incident can be rolled back with a branch from `parentTimestamp`. Also back up the Alchemy state store.

### 7.4 CI workflow sketch (GitHub Actions)
Credentials are minted by a one-time `stacks/github.ts`, deployed locally with `--profile admin`:
- `Cloudflare.ApiToken.AccountApiToken` with Workers, Hyperdrive, KV, R2 and Secrets Store Write permissions, pushed with `GitHub.Secret`.
- A Neon project-restricted key, `Neon.OrganizationApiKey({ orgId, projectId: nonprod.projectId })`, as `NEON_API_KEY_PREVIEW`.
- A broader Neon key as an environment-scoped secret on `GitHub.Environment("production")`, with reviewers and `deploymentBranchPolicy: { customBranchPolicies: ["main"] }`.

State uses `Cloudflare.state()`.

```yaml
# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    branches: [main]
  pull_request:
    types: [opened, reopened, synchronize, closed]

concurrency:
  group: deploy-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: false            # never interrupt a deploy mid-migration

env:
  STAGE: ${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.number) || 'prod' }}
  CI: "true"

jobs:
  check:
    if: github.event.action != 'closed'
    runs-on: ubuntu-latest
    permissions: { contents: read }
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: pnpm/action-setup@v4
        with: { version: 10, run_install: false }
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck && pnpm test:unit
      - name: Migrations are linear vs main
        if: github.event_name == 'pull_request'
        run: |
          newest_main=$(git ls-tree --name-only origin/main migrations/ | sort | tail -1)
          for f in $(git diff --name-only --diff-filter=A origin/main...HEAD -- migrations/ | sort); do
            [[ "$f" > "$newest_main" ]] || { echo "::error::$f sorts before $newest_main; rename it"; exit 1; }
          done
      - name: Generated SQL is committed
        run: pnpm drizzle-kit generate && git diff --exit-code -- migrations/

  preview:
    needs: check
    if: github.event_name == 'pull_request' && github.event.action != 'closed' && github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    permissions: { contents: read, pull-requests: write }
    environment: preview
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10, run_install: false }
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec alchemy provider check-env
        env: &preview-env
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          NEON_API_KEY: ${{ secrets.NEON_API_KEY_PREVIEW }}
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          PULL_REQUEST: ${{ github.event.number }}
          GITHUB_SHA: ${{ github.event.pull_request.head.sha }}
      - run: pnpm exec alchemy deploy --stage "$STAGE" --yes   # Branch+migrations, Hyperdrive, MCP Worker, web; GitHub.Comment posts URLs
        env: *preview-env
      - run: STAGE="$STAGE" pnpm test:e2e                       # hit preview MCP + web URLs
        env: *preview-env

  cleanup:
    if: github.event_name == 'pull_request' && github.event.action == 'closed' && github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    permissions: { contents: read, pull-requests: write }
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10, run_install: false }
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - name: Safety check
        run: case "$STAGE" in pr-[0-9]*) ;; *) echo "refusing to destroy $STAGE"; exit 1;; esac
      - run: pnpm exec alchemy destroy --stage "$STAGE" --yes  # deletes branch/Hyperdrive/Workers; project + comment remain
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          NEON_API_KEY: ${{ secrets.NEON_API_KEY_PREVIEW }}
          PULL_REQUEST: ${{ github.event.number }}

  staging:
    needs: check
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    permissions: { contents: read }
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10, run_install: false }
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec alchemy deploy --stage staging --yes
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          NEON_API_KEY: ${{ secrets.NEON_API_KEY_STAGING }}

  prod:
    needs: staging
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    permissions: { contents: read }
    environment: production            # GitHub.Environment with reviewers + branch policy
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10, run_install: false }
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec alchemy plan --stage prod                # review migration/replace actions in logs
        env: &prod-env
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN_PROD }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID_PROD }}
          NEON_API_KEY: ${{ secrets.NEON_API_KEY_PROD }}
      - run: pnpm exec alchemy deploy --stage prod --yes        # protect() makes any replace/delete of tutor-prod fail
        env: *prod-env
```
Notes on the workflow:
- **YAML anchors:** GitHub Actions has supported YAML anchors since 2025. If that isn't available, inline the env blocks.
- **Ordering:** `staging` deploys before `prod`, which also guarantees `tutor-nonprod` exists for later PRs.
  - One gap: a PR opened before staging has ever deployed fails with `InvalidReferenceError`. Bootstrap staging once.
- **Root action alternative:** `alchemy-run/alchemy@<sha>` could replace the preview and cleanup jobs, but it names stages `staging-<n>`, has no test step and no environment gating, and is pinned to `@main` in the docs. Pin it to a commit SHA if you use it.
- **Pinned versions:** use exact `alchemy` and `@alchemy.run/*` versions in `package.json`, and a Renovate group so they update together and only deliberately.
- **Preview state lifetime:** each `pr-N` state record lives in the state store until destroy. If the cleanup job fails, Neon's `expiresAt` deletes the branch, but Hyperdrive and Workers linger. Add a scheduled sweeper workflow that lists open PRs and destroys orphaned `pr-*` stages.

---

## Sources (web)
- npm registry metadata: https://registry.npmjs.org/alchemy (dist-tags and release times) and https://registry.npmjs.org/@alchemy.run%2Fneon
- GitHub repo page: https://github.com/alchemy-run/alchemy (1.7k stars, 241 forks)
- ecosyste.ms: https://awesome.ecosyste.ms/projects/github.com%2Falchemy-run%2Falchemy
- socket.dev weekly downloads: https://socket.dev/npm/package/alchemy/overview/0.93.12
- AWS Fundamentals review (v1 era): https://awsfundamentals.com/blog/alchemy-reimagining-iac
- Neon pricing: https://neon.com/pricing
- v1 Vercel provider docs: https://v1.alchemy.run/providers/vercel/project/
- encore.dev SST alternatives (no Alchemy mention): https://encore.dev/articles/sst-alternatives
