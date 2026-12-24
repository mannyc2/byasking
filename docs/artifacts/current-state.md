# Socratic tutor: current state

Last updated Dec 24, 2026

## Where things stand

The tutor has been rebuilt as v3. `code/` is a pnpm and Turborepo monorepo of twenty-one workspaces, fourteen packages and seven apps, all on Effect 4.2.1, with `effect-diagram` 3.0.0 from npm. An agent connects over MCP, tutors a course, and every check, level and review lands in that learner's own Durable Object. Reviews are scheduled by FSRS-6 or by the older ladder of fixed intervals: a deployed stage runs the ladder unless its `SCHEDULER` variable says `fsrs6`, which the dev server uses. The web app, the terminal app and the iOS app all run against one typed API.

Waves 1 to 4 are merged on `v3-rebuild`, and waves 5 and 6 on `wave6/atlas-v2-step`. Wave 7 is on `wave7/consumer-components`: the consumer redesign (decision 35), the single API contract, sign-in for the phone, and the gaps listed under [Wave 7](#wave-7). Wave 8, a refactor, was on `wave8/effect-refactor` and is listed under [Wave 8](#wave-8), and so is [a new learner's first lesson](#a-new-learners-first-lesson). All of it has been on `main` since 2026-12-24.

v3 was first deployed to the `dev` stage on 2026-12-24, over v2. Its pages, sign-in form and MCP address answer there, but nobody has signed in or taken a lesson on it yet. Each person gets a new learner id, so what they did in v2 is still stored but isn't shown, and an agent connected to v2 has to connect again. That deploy was made by hand: the Deploy workflow still stops, because the repo has no deploy settings ([the README](../../code/README.md#deploy) lists them). Everything below is checked by the test suites, by the end-to-end suite over in-memory databases, and by hand in a browser against the dev server.

## What is built

| Part | Where | What works |
| --- | --- | --- |
| Domain | `packages/domain` | Ids, text checks, events, deciders, level rules and the projection, all pure |
| Contracts and tools | `packages/capability`, `packages/core` | 76 contracts: 37 are MCP tools and 75 are HTTP endpoints, most of the tools being both. The web, terminal and iOS clients are made from the same contracts, and so is the skill text an agent follows |
| D1 | `packages/d1` | One way to open Drizzle on a D1 database, with typed errors and batches, for accounts, billing and courses, and an in-memory one for tests |
| Reviews | `packages/scheduler` | FSRS-6 through ts-fsrs 5.4.2, at 0.9 retention with no fuzz, beside the old ladder of 1, 3, 7, 14, 30 and 60 days |
| Learner store | `packages/learner-store` | One Durable Object per learner, SQLite through Drizzle, an outbox, live updates, the diagram repo |
| Accounts | `packages/auth`, `apps/api` | `stp_` tokens with a keyed HMAC, OAuth 2.1 for agents, magic-link sign-in with a choice of EU storage, device codes for the terminal, an email link that opens the iOS app, and a D1 directory. Settings, a key vault for a learner's own Anthropic key, step-up, an hourly sweep and account deletion |
| MCP and API | `apps/api` | Stateless MCP `2026-07-28` at `/mcp`, `/api` for a cookie or a bearer token, the live socket, queues for reminders by email and for analytics, and three Workflows: account deletion, corpus ingest and the starter library |
| Courses | `packages/course` | Shared courses, the corpus engine with search, citation checks, the catalogue API, and a starter library that each stage publishes for itself within an hour of a deploy |
| Hosted agent | `packages/agent` | Our own tutor agent on the session page, the beat writer, a Decision grader, entitlement and model access, and the grader's rules. It also drafts the skill map of a course a learner typed a goal for. A conversation lasts only as long as the Worker that holds it; the checks are what is kept |
| Diagrams | `packages/diagram` | effect-diagram 3: the tutor's look, engine, board and web views, with deciders, MCP and HTTP contracts and a store behind them |
| Web app | `apps/web` | Today, Courses, Course, Skill, History, Reader, every Settings tab, the Session page with its live stage, the course studio at `/studio`, and `/device`, where a terminal's code is typed. `/welcome` is the public landing page, with a lesson to try and no account. A content security policy goes out with every page |
| Design system | `packages/design-system` | Tokens, and the primitives on the web, iOS and the terminal, with editable code lines |
| Components | `packages/ui` | 87 component folders, each with a web and an iOS view, and a terminal view where the terminal app draws it. [The plan](component-plan.md) lists the ones it set out to build |
| Gallery | `apps/gallery` | 119 exhibits, drawn with the real web and iOS views. The terminal's views have tests of their own and no frame here |
| Terminal app | `apps/tui` | `byasking` on OpenTUI, signed in by device code: Today, courses, skills, sessions, the reader and settings. History waits on an [open question](#open-questions) |
| iOS app | `apps/ios` | Signed in by an email link or a device code, with the same pages and account management. Tested with the native views under Node, never yet in a simulator or on a phone |
| Media | `packages/media` | Code morph and the narration player on one clock, for the web and iOS. No voice provider is connected, so a beat is read in silence |
| Billing | `packages/billing` | Plans, one free lesson for each account, Stripe checkout and webhooks, spend limits, the age gate and the export of everything we hold |
| End-to-end tests | `apps/e2e` | The Worker's own code over in-memory databases, M0 to M5, and the dev server the web app runs against |
| Infrastructure | `apps/infra` | One Alchemy stack: one hostname per stage, email sending, queues, alerts |

Written and tested in `packages/domain`, but not connected: BKT for the history view. The final a week after a course is finished is offered by the terminal app only; no server rule asks for it.

## Waves 3 to 6

All are merged; the commits say what each one did.

| Wave | What it did |
| --- | --- |
| 3, with the Effect Diagram 3 lanes | The account lifecycle, the multi-screen web app, the live session stage, shared courses and corpora, the hosted tutor and FSRS-6, and `@tutor/diagram` |
| 4 | The terminal and iOS apps, code morph and narration, the course studio, billing and the Hosted plan, the end-to-end tests and CI, and the landing page |
| 5 | Billing, grants and studio routes wired into the Worker, `/device`, and a first visual redesign (decision 34) |
| 6 | Today as a desk with a roster, filters and tracing on the skill map, the session panel and skill tabs |

## Wave 7

- **One API contract.** Every client is made from the contracts in `@tutor/core`, and `/api` takes a cookie or a bearer token.
- **The consumer redesign** (decision 35), on the web, iOS and in the terminal. It was reviewed on 2026-12-24, and what changed is under [the first lesson](#a-new-learners-first-lesson).
- **EU storage is honoured.** The sign-in form carries the choice made on the landing page, and the learner's object is created in the EU. Before this the choice was dropped and everyone was placed globally.
- **The iPhone signs in by email.** The app keeps a secret, the mailed link only gives it a code, and it takes both to get a token. An account first made this way is placed globally, since only the web asks about the EU.
- **A content security policy** for the web app: scripts from our own files only (`apps/web/public/_headers`).
- **The starter library publishes itself** through a Workflow the hourly cron starts, once for each version of the library and day.
- **One set of test fakes** in `apps/api/src/testing`, used by the API's tests, the end-to-end tests and the dev server.

## Wave 8

A refactor that adds no features. Production code went from 90,797 lines to 82,317.

- **Unused code is gone:** the voice providers, book and HTML import, diagram stories and the agent's own verbs, the engine that served a saved beat in place of a new one, and its reuse report, reminders by webhook, and the components and primitives no app drew. Code morph stays, since the landing page shows it.
- **Transcript import isn't offered.** `import_session` and `submit_import` are still written in `packages/core`, but no surface lists them until something reads what they store. Until then, the skill has the learner's own agent use an old chat as a hint: it sets starting levels of 1 or 2 in a new course and records none of the old answers.
- **One of each:** one diagram engine, one vector search, one structured model call, one deletion path, one in-memory D1 for tests, and one set of skill map rules, which the studio now shares with the server. Today, the start form, the session run and D1's bookmark are shared by the apps in `packages/client`.
- **Fixed on the way:** simple diagrams keep who made each part and what it signals, the unsubscribe link in a reminder works, a session idle for over two hours stays closed, the landing page's link starts the Meno course, and a skill placed at level 3 or above gets a first review (it had no review date, so it never came back).
- **The hosted tutor's prompt is cached.** Every model call sent about 60,000 characters of instructions and tools at full price. The shared part and the talk are now read from Anthropic's cache, which our estimate puts at 60 to 75% off a session on Haiku 5.5.
- **A new migration, `stage`,** adds the four `stage_*` tables to each learner's object, and the projection is at version 5. A local object made by an earlier build has to be deleted first.

## A new learner's first lesson

The review of decisions 35 and 36 kept the look and found that someone new, with no agent and no plan, couldn't reach a lesson. Now they can: sign in, type a goal, get a course with a skill map, and be taught on the page.

- **One free lesson for each account,** on our own model key. An account gets `BILLING_FREE_CENTS` (10) once, for life, and everyone's free use together stops at `BILLING_FREE_MONTH_CENTS` (2000) a month. A stage with no `ANTHROPIC_API_KEY` gives nothing away. The figure for a lesson, 5 to 7 cents, is our estimate and hasn't been measured on the real API. [The cost doc](tutor-cost-at-scale.md#free-tier-abuse-and-rate-limiting) has the reasons.
- **Our model drafts the skill map** when a learner types what they want to learn (`draft_course`, HTTP only), on the web, iOS and in the terminal. An account that pays nothing gets ten drafts. When nobody can pay for one, the course starts with a single skill, as before. The prompt has run only against a stand-in so far.
- **The lesson page has no dead end.** It picks "Teach me here" when no agent is connected, says when the lesson is free, and says what to do when nobody can pay for one. With an agent connected, it says what to ask it.
- **Today and the landing page speak to someone new.** Today offers a course first and an agent second. The landing page has no protocol names, and its body text is out of the serif that is kept for the tutor's words.
- **Signing in and approving an app** look like the rest of the app. The API writes those pages itself from the design system's tokens.
- **Smaller fixes:** dimmed parts of a picture are readable (at least 4.7:1), each course in the library has a cover of its own, a skill map leaves out the lines that others already imply, and a skill at level 3 counts as learned.
- **A level comes down by itself** after two wrong unprompted answers on different days with no unprompted right one between them. Removing one of those answers puts the level back. The tutor is told, the lesson page says so, and the skill's history gives the reason.
- **The first load is less than half the size.** Only pages that draw load the drawing library. Compressed, Today went from 829 kB to 356 kB, a course from 839 to 510, a lesson from 852 to 604 and the landing page from 844 to 590.

## Next

1. Add the repo's deploy settings ([the README](../../code/README.md#deploy) lists them), so a push to `main` deploys `dev`, and the model key, without which `dev` gives no free lesson and drafts no course.
2. Check on `dev` what a stand-in can't show: what a hosted lesson costs, and whether the drafted skill maps are any good. Then check the first milestone end to end: a course started in Claude Code resumes two days later with its reviews due, and a claude.ai connector, the terminal and the iPhone carry it on.
3. Run the iOS app in a simulator and on a phone. Its date, time and slider fields need Swift modules, which take a Mac to build.
4. Move a stage to FSRS-6 (`SCHEDULER=fsrs6`) once it has a few months of real reviews to compare the two on. Until then it stays on the ladder.
5. Set the Hosted plan's price and open it: a price in Stripe, then its id and Stripe's two secrets in the repo's settings.

[The milestones](system-design.md#milestones) have the detail.

## Stack and versions

Every version is pinned exactly. Effect and its packages, and Alchemy and its packages, move together.

| Concern | Choice | Version | Maturity |
| --- | --- | --- | --- |
| Language | Effect, with every `@effect/*` package at the same version | 4.2.1 | Core stable; `ai`, `http-api`, `sql` and `ui` are unstable or experimental |
| Frontend | Effect UI (`effect/ui`, `effect/ui/html`, `effect/ui/kit`), `@effect/ui-devtools` | 4.2.1 | Experimental |
| iOS | `@effect/ui-native` on React Native | 4.2.1, react-native 0.88.1 | Experimental |
| Terminal | `@effect/ui-opentui` on OpenTUI | 4.2.1, `@opentui/core` 0.9.19 | Experimental |
| MCP server | `effect/ai` `McpServer`, stateless, protocol `2026-07-28` only | 4.2.1 | Unstable |
| Reviews | FSRS-6 through ts-fsrs | 5.4.2 | Stable |
| Infrastructure | Alchemy with `@alchemy.run/cloudflare` and `@alchemy.run/better-auth` | 2.0.0-beta.88 | Beta, breaking changes most releases |
| Learner store | A Durable Object per learner with SQLite, through Drizzle | drizzle-orm 1.0.0-rc.5 | Durable Objects are GA, Drizzle is a release candidate |
| Global store | Cloudflare D1, through Drizzle | drizzle-orm 1.0.0-rc.5 | GA; read replicas in beta |
| Web sign-in | Better Auth magic links | better-auth 1.7.30 | The Alchemy wrapper is beta |
| Email | Cloudflare Email Sending | A Cloudflare service | Public beta; needs the Workers Paid plan to reach any address |
| OAuth for agents | `@cloudflare/workers-oauth-provider` | 1.4.2 | Stable, but it doesn't enforce scopes, so we do |
| Diagrams | `@effect-diagram/*` from npm, behind `@tutor/diagram` | 3.0.0 | Released; its `Board` is still marked experimental |
| Build | Vite | 8.4.1 | Stable |
| Checks | TypeScript, `@effect/tsgo`, Oxlint, oxfmt, Vitest, Turborepo | 5.9.3, 0.78.3, 1.98.0, 0.83.0, 5.1.2, 2.11.16 | Stable |
| Runtime types | `@cloudflare/workers-types` | 5.20261202.1 | Stable |

## Which doc to read

| For | Read | Status |
| --- | --- | --- |
| How v3 runs: packages, tokens, tables, queues, lint rules | [v3 architecture](v3-architecture.md) | Canonical |
| Why it has this shape, and the parts still to build | [System design](system-design.md) | Current |
| What the components are and where each one stands | [Component plan](component-plan.md) | Current |
| How logic and views split across the web, iOS and the terminal | [Component logic and surfaces](component-logic-and-surfaces.md) | Settled |
| How to add to the gallery | [Component gallery](component-gallery.md) | Current |
| Look, behaviour and wording rules | [DECISIONS.md](../research/design-system/DECISIONS.md), decisions 1 to 37 | Current |
| Courses, corpora and sharing (M3) | [Interface and corpus design](interface-and-corpus-design.md) | Reference; its session screen is superseded |
| Why the data is split the way it is | [Tutor table design](tutor-table-design.md) | Reference; its tables are superseded |
| Effect patterns for the API | [Tutor API design](tutor-api-design.md) | Reference; v3 architecture wins |
| What it costs to run | [Tutor cost at scale](tutor-cost-at-scale.md) | Written for the v2 design on 2026-12-01 |
| Running the checks and deploying | [code/README.md](../../code/README.md) | Current |

## Settled decisions

These are agreed and the code builds on them; newest first. Where a later one replaced an earlier one, the earlier row says so.

| Decision | Where it was decided | Date |
| --- | --- | --- |
| Each account gets one free lesson on our own model key | The owner's answer in the main chat | 2026-12-24 |
| Our model drafts the skill map of a course a learner typed, with a limit for each account | The owner's answer in the main chat | 2026-12-24 |
| The v3 architecture: one Learner object per learner, D1 as a directory, stateless MCP, one contract per tool, an outbox for everything that leaves | [v3 architecture](v3-architecture.md) | 2026-12-19 |
| Pictures in a session are our own drawings, in the chat; an agent doesn't send HTML | Decision 32 | 2026-12-19 |
| What Today shows | Decision 33 | 2026-12-19 |
| Web and iOS first, then the terminal | Decision 25 | 2026-12-19 |
| A component starts as one function with options; a part is split out when a screen needs it | Decision 29 | 2026-12-19 |
| The rest of the Mobbin styling study is adopted | Decision 23 | 2026-12-19 |
| MIT licence for the code | `LICENSE` | 2026-12-17 |
| Mail goes through Cloudflare Email Sending, not Resend | [cloudflare-email.md](../research/cloudflare-email.md) | 2026-12-17 |
| The app, the API, MCP and sign-in share one hostname per stage | The first deploy; `apps/web/src/forward.ts` | 2026-12-17 |
| Grading is a `Grader` service; our model's grading is paid by the learner's own key, or else the paid plan | System design, Grading | 2026-12-17 |
| Each course's owner decides whether it carries the original language beside the translation | The owner's reply in the main chat | 2026-12-16 |
| A paid plan covers beats from our own model; beats from a learner's own agent over MCP stay free | The owner's reply in the main chat | 2026-12-16 |
| Open core: the code is public and we sell the hosted service | The owner's reply in the main chat | 2026-12-16 |
| Course owners see counts only (enrolled, active this week, finished), never a learner's answers or levels | The owner's reply in the main chat | 2026-12-16 |
| The catalogue starts with public-domain translations that have standard reference units, such as Jowett's Plato with Stephanus numbers | The owner's reply in the main chat | 2026-12-16 |
| Move every Effect package from 4.2.0 to 4.2.1 | The owner's comment on this doc's open questions | 2026-12-15 |
| Build against effect-diagram's coming release. Code started first, so its build was vendored until 3.0.0 came out on npm | The owner's comment on this doc's open questions | 2026-12-15 |
| Code morph is built in Effect UI, not as a React island | The owner's comment on this doc's open questions | 2026-12-15 |
| Beats can be made by our own model or by a learner's connected agent through MCP | The owner's comment on this doc's open questions | 2026-12-15 |
| claude.ai works in the first release, so OAuth with CIMD and DCR moves into M0 | The owner's comment on this doc's open questions | 2026-12-15 |
| Learner data stays in one Durable Object per learner, with Postgres kept as a fallback behind the learner store | The owner asked for best practice in a comment here; the system design's reasons and the cost doc's recommended setup both rest on it | 2026-12-15 |
| The interface doc's and design system's changes get merged into the system design | The owner's comment on this doc's open questions | 2026-12-15 |
| Logic lives apart from views (component.logic), so one component drives web, an iOS app and a terminal UI | The owner's message in the main chat; [component logic and surfaces](component-logic-and-surfaces.md) | 2026-12-15 |
| Every library API we use gets a written decision in a notes file kept next to a regenerated export index | The owner's message in the main chat; format in docs/research/api-ceremony/README.md | 2026-12-15 |
| No values joined by separators such as a middle dot or slash; a lint check enforces it | The owner's message; decision 14 | 2026-12-15 |
| The session has no chat panel: the tutor's words are captions under the picture, the answer bar only waits, and the learner's answers join the map as their own nodes | The owner's principles in the design system thread, then their "ok" and "Build it"; decision 11 | 2026-12-15 |
| The tutor states its guesses and asks only the one Socratic question; one item menu (why, not what I meant, remove) on anything it made | The owner's principles; decisions 12 and 13 | 2026-12-15 |
| Agree in words what a screen shows before anyone draws it | The owner's principles in the design system thread | 2026-12-15 |
| Type is Source Serif 4 for reading and Atkinson Hyperlegible Next and Mono for the app, on the slate grey ground | The owner kept the picks on the options canvas; decision 6 | 2026-12-12 |
| Colour only marks what the tutor points at, every signal also has a shape, and the stage is light | The owner's feedback on v0.1; decisions 1 to 5 | 2026-12-09 |
| The design system ships primitives, not built-up components | The owner's feedback on v0.1; decisions 7 and 8 | 2026-12-05 |
| Any agent can drive the stage through one toolkit (our hosted agent, claude.ai, Claude Code) | The owner's answers in the interface thread; interface and corpus design | 2026-12-04 |
| Text first, with narration added later on the same clock | The owner's answers in the interface thread | 2026-12-04 |
| The whole course, corpus included, is what people share: private, link-only or public, and copyable; progress and messages stay with each learner | The owner's answers in the interface thread | 2026-12-04 |
| Learners can answer on the stage. The other half, free-form visuals like Claude artifacts, was replaced by decision 32 | The owner's answers in the interface thread | 2026-12-04 |
| Alchemy 2.0.0-beta.88 with Website.EffectUI, client-rendered first behind a small Worker that forwards the API's paths | The owner asked to use the new Alchemy; system design rev 22 | 2026-12-04 |
| Effect UI taken from effect/ui instead of a vendored copy. The version, 4.2.0, was replaced by 4.2.1 | The owner asked to update for 4.2.0; API design doc rev 29 and system design rev 22 | 2026-12-02 |
| The server enforces level rules and the review schedule; the agent only teaches and reports what it saw | System design, Summary | 2026-12-01 |
| No effect/workflow or effect/cluster; durability comes from object alarms, queues and one Cloudflare Workflow | System design, Stack | 2026-12-01 |
| Contracts are copied from Ratstack's capability package rather than depended on | System design, Stack | 2026-12-01 |

## Superseded docs and files

These are older versions kept for reference. Read the newer one in each row. Paths are under `docs/`.

| Older | Replaced by |
| --- | --- |
| The runtime as designed before v3 (three hostnames, OAuth in KV, an artifact Worker), and v2's session object for older MCP versions, CRC32 tokens, `show_beat`, `read_answer` and `note_misconception` | [v3 architecture](v3-architecture.md) |
| The tables in [Tutor table design](tutor-table-design.md) and `research/table-design/` | `packages/learner-store/src/db/schema.ts` and `packages/auth/src/db/schema.ts` in `code/` |
| The session screen and HTML artifacts in [Interface and corpus design](interface-and-corpus-design.md) | Decisions 11 and 32 |
| `research/effect-sketches/` | The packages in `code/` |
| `research/design-system/src/` and the reference page in `artifacts/design-system/` | `code/packages/design-system` and the gallery |
| `research/effect-export-index/` for effect 4.2.0 | `research/api-ceremony/`, which covers more libraries |
| The Effect export map tables in [Tutor API design](tutor-api-design.md) | `research/api-ceremony/view/effect.md`. The doc's patterns still stand |
| `research/effect.md`, `alchemy.md`, `ratstack.md`, `effect-institute.md` and `system-design-notes/` | The design docs, which folded them in. Good background |
| `research/api-ceremony/sources/system-design@rev23.md` | A frozen copy for citing line numbers; the live system design is the source of truth |

## Open questions

- **Whether every client we care about speaks MCP `2026-07-28`,** since v3 answers nothing older. Check claude.ai, ChatGPT and Cursor against the deployed `dev` stage.
- **What the Hosted plan costs.** The landing page says what it includes and that its budget is shown before each session, and names no price until billing sets one.
- **Whether the terminal app may manage the account,** as the iPhone can. Without it, its History page and a session's final check can't load. With it, a stolen terminal token can do more.
- **Whether to keep a hosted tutor's conversation** in the learner's own storage. The design says no ("codes, not conversations"), and the tutor tells learners the same.

How an agent hears of an answer given on the page is settled: the page sends it with `submit_answer`, and the agent reads it with the `read_answer` tool.

Earlier questions are all answered, and the answers are rows in the table above.
