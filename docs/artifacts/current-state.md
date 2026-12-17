# Socratic tutor: current state

Last updated Dec 15, 2026

## Where things stand

The tutor is fully designed and its design system is built, but no app code exists yet and nothing is deployed. The architecture, interface, data, cost and visual language are settled in five docs. Code so far is the design system, type-checked sketches of the architecture and the API tooling, all in the project's research folder.

Today's work is the component plan, the split of logic from views for web, iOS and a terminal UI, and a decision on how we use each library API. One thing waits on you: which library to walk through first. On 2026-12-15 you approved merging the newer designs into the system design, making claude.ai work in the first release, and moving to effect 4.2.1. Building starts with milestone M0 and its four one-day spikes.

## Stack and versions

Every version below is pinned exactly, and Effect, Alchemy and the @alchemy.run packages move together as a group. The full list of 29 libraries, with the 14 candidates not yet decided, is in research/api-ceremony/libraries.json.

| Concern | Choice | Version | Maturity |
| --- | --- | --- | --- |
| Language | Effect, with every @effect package at the same version | 4.2.1 | Core stable; ai, http-api, rpc and ui are unstable namespaces |
| Frontend | Effect UI (effect/ui, effect/ui/html, effect/ui/kit) plus @effect/ui-devtools | 4.2.1 | Unstable namespace that ships inside effect |
| MCP server | effect/ai McpServer, request-scoped for the 2026-07-28 protocol and a long-lived lane in a Durable Object for older clients | 4.2.1 | Unstable; the Durable Object lane is untested |
| Infrastructure | Alchemy with @alchemy.run/cloudflare, frontend-frameworks, test and better-auth | 2.0.0-beta.88 | Beta with breaking changes most releases |
| Frontend hosting | Cloudflare.Website.EffectUI plus a small Worker that forwards /api | 2.0.0-beta.88 | New in beta.88 |
| Learner store | One Durable Object per learner with SQLite, Drizzle for migrations only | drizzle-orm 1.0.0-rc.5 | Durable Objects are GA, Drizzle is a release candidate |
| Global store | Cloudflare D1 through @effect/sql-d1 | 4.2.1 | GA, atomic batch only |
| Web sign-in | Better Auth magic links sent through Resend | better-auth 1.7.30 | The Alchemy wrapper is beta |
| OAuth for agents | @cloudflare/workers-oauth-provider | 1.4.2 | Stable, but it doesn't enforce scopes |
| Scheduler | ts-fsrs pinned to FSRS-6, a simple ladder first | 5.4.2 | Mature |
| Hosted agent | @effect/ai-anthropic with the same Toolkit, bring your own key | 4.2.1 | Unstable namespace |
| Runtime types | @cloudflare/workers-types | 5.20261202.1 | Stable |
| Contracts | A copy of Ratstack's capability package with a scope field added | Owned by us | Small enough to own |

The stack is written down in the Stack table of [Socratic tutor: system design](system-design.md). Effect 4.2.1 is the newest on npm, and the tutor moved to it on 2026-12-15 while Alchemy stays at 2.0.0-beta.88. The design system's saved reference page still shows its 4.2.0 build.

## Settled decisions

These are agreed and the designs build on them; newest first. Anything still being weighed is under Open questions.

| Decision | Where it was decided | Date |
| --- | --- | --- |
| Each course's owner decides whether it carries the original language beside the translation | Your reply in the main chat | 2026-12-16 |
| A paid plan covers beats from our own model; beats from a learner's own agent over MCP stay free | Your reply in the main chat | 2026-12-16 |
| Open core: the code is public and we sell the hosted service | Your reply in the main chat | 2026-12-16 |
| Course owners see counts only (enrolled, active this week, finished), never a learner's answers or levels | Your reply in the main chat | 2026-12-16 |
| The catalogue starts with public-domain translations that have standard reference units, such as Jowett's Plato with Stephanus numbers | Your reply in the main chat | 2026-12-16 |
| Move every Effect package from 4.2.0 to 4.2.1 | Your comment on this doc's open questions | 2026-12-15 |
| Build against effect-diagram's coming release, which should land before code starts | Your comment on this doc's open questions | 2026-12-15 |
| Code morph is built in Effect UI, not as a React island | Your comment on this doc's open questions | 2026-12-15 |
| Beats can be made by our own model or by a learner's connected agent through MCP | Your comment on this doc's open questions | 2026-12-15 |
| claude.ai works in the first release, so OAuth with CIMD and DCR moves into M0 | Your comment on this doc's open questions | 2026-12-15 |
| Learner data stays in one Durable Object per learner, with Postgres kept as a fallback behind the learner store | You asked for best practice in a comment here; the system design's reasons and the cost doc's recommended setup both rest on it | 2026-12-15 |
| The interface doc's and design system's changes get merged into the system design | Your comment on this doc's open questions | 2026-12-15 |
| Logic lives apart from views (component.logic), so one component drives web, an iOS export and a terminal UI | Your message in the main chat; the plan is being written now | 2026-12-15 |
| Every library API we use gets a written decision in a notes file kept next to a regenerated export index | Your message in the main chat; format in research/api-ceremony/README.md | 2026-12-15 |
| No values joined by separators such as a middle dot or slash; a lint check enforces it | Your message; decision 14 in research/design-system/DECISIONS.md | 2026-12-15 |
| The session has no chat panel: the tutor's words are captions under the picture, the ask bar only waits, and the learner's answers join the map as their own nodes | Your principles in the design system thread, then your "ok" and "Build it"; decision 11 | 2026-12-15 |
| The tutor states its guesses and asks only the one Socratic question; one item menu (why, not what I meant, remove) on anything it made | Your principles; decisions 12 and 13 | 2026-12-15 |
| Agree in words what a screen shows before anyone draws it | Your principles in the design system thread | 2026-12-15 |
| Type is Source Serif 4 for reading and Atkinson Hyperlegible Next and Mono for the app, on the slate grey ground | You kept the picks on the options canvas; decision 6 | 2026-12-12 |
| Colour only marks what the tutor points at, every signal also has a shape, and the stage is light | Your feedback on v0.1; decisions 1 to 5 | 2026-12-09 |
| The design system ships primitives, not built-up components | Your feedback on v0.1; decisions 7 and 8 | 2026-12-05 |
| Any agent can drive the stage through one toolkit (our hosted agent, claude.ai, Claude Code) | Your answers in the interface thread; interface and corpus design | 2026-12-04 |
| Text first, with narration added later on the same clock | Your answers in the interface thread | 2026-12-04 |
| The whole course, corpus included, is what people share: private, link-only or public, and copyable; progress and messages stay with each learner | Your answers in the interface thread | 2026-12-04 |
| Visuals are free-form like Claude artifacts, with effect-diagram supported natively, and learners can answer on the stage | Your answers in the interface thread | 2026-12-04 |
| Alchemy 2.0.0-beta.88 with Website.EffectUI, client-rendered first behind a small Worker that forwards /api | You asked to use the new Alchemy; system design rev 22 | 2026-12-04 |
| Effect 4.2.0, with Effect UI taken from effect/ui instead of a vendored copy | You asked to update for 4.2.0; API design doc rev 29 and system design rev 22 | 2026-12-02 |
| The server enforces level rules and the review schedule; the agent only teaches and reports what it saw | System design, Summary | 2026-12-01 |
| No effect/workflow or effect/cluster; durability comes from object alarms, queues, cron and one Cloudflare Workflow | System design, Stack | 2026-12-01 |
| Contracts are copied from Ratstack's capability package rather than depended on | System design, Stack | 2026-12-01 |

## Areas and their latest docs

Each area links its newest doc. Status is a dropdown, so you can change it as things move.

| Area | Latest doc | Status | Where it stands |
| --- | --- | --- | --- |
| Architecture | [Socratic tutor: system design](system-design.md), rev 128 | Settled | One Worker on three hostnames, a Durable Object per learner, global D1, MCP and OAuth, Alchemy infrastructure, milestones M0 to M5. The interface doc, the design system and today's decisions were merged in on 2026-12-15, and courses replace topics throughout. Your answers on paid beats, open core, owner counts and the first texts went in on 2026-12-16. The Effect and Alchemy Cloudflare answers and design system decisions 15 to 22 went in the same day, then Effect answers 9 to 32. You chose both alerts for cron and dead-letter failures, which settled that question. Three changes from building M0 went in too: OAuth tokens keep the library's format, OAuth grants read and write only until M1, and the API Worker serves sign-in and consent. OAuth state then moved from KV’s instant mode, which needs a private beta, to a Durable Object store, which closed the storage risk. On 2026-12-17 a Grader service went in, so an answer is graded either by the learner’s agent or by a structured rating from our model, and you chose who pays for those model calls: the learner’s own key when they give one, otherwise the paid plan. The same day the session page started keeping each beat in the learner’s own object rather than R2, and a few M2 parts, such as the other scene kinds, are noted as still to come. Nothing is open now. |
| Interface, courses and corpora | [Socratic tutor: interface and corpus design](interface-and-corpus-design.md), rev 13 | Settled | Beats on a fullscreen stage, courses as the shared unit, corpora split by their own references, new MCP tools. Its docked conversation rail is replaced by the design system's session without a chat panel |
| Data | [Tutor table design](tutor-table-design.md), with SQL in research/table-design | Settled | 15 tables in each learner's object and 3 in D1 beside Better Auth's own. The course, corpus and beat tables from the interface doc aren't designed yet |
| Cost | [Tutor cost at scale](tutor-cost-at-scale.md), model in research/cost-model/cost.py | Settled | At 1 million active learners, about $3,500 a month on the recommended setup against about $17,400 on the original one. A hosted agent on Haiku 5.5 for a quarter of learners adds about $77,500 |
| Library APIs | research/api-ceremony, with [Tutor API design](tutor-api-design.md) for the Effect patterns | In progress | 27,812 exports across 29 libraries indexed, with proposed uses pre-filled and none decided yet. Going through them library by library is next |
| Design system | [Socratic tutor: design system](design-system/index.html) reference page, rules in research/design-system/DECISIONS.md (v0.3) | Settled | Tokens, primitives and the session screen built and type-checked, with contrast and separator checks. Keyboard controls and citation chips aren't built |
| Look and feel options | [Socratic tutor: look and feel options](look-and-feel-options/) canvas | Settled | Type and colour picks kept; the session boards show the layout you approved |
| Components | [Socratic tutor: component plan](component-plan.md) | In progress | Every screen's components with their parts, variants and composition, in the shadcn style. Written and waiting on your answers |
| Logic and surfaces | [Socratic tutor: component logic and surfaces](component-logic-and-surfaces.md), written | In progress | How component.logic drives web, the iOS export and the terminal UI, with one type-checked example. Written and waiting on your answers |
| Component styling | Mobbin research | Queued | Starts once the components plan and the logic replan are back |

## Built in code versus only designed

M0 is built and tested in the project's tutor folder but not deployed yet, and there is no code repository. The rest is the design system, type-checked sketches and tooling in the research folder.

| What | Where | State |
| --- | --- | --- |
| M0: MCP tools on both MCP versions, the learner Durable Object, personal tokens, OAuth with a consent page and its store in a Durable Object, magic-link sign-in, the Effect UI web app check, the Alchemy stack with both alerts, and lint rules | tutor folder in the project files | 61 tests, lint and type checks pass on effect 4.2.1 and Alchemy beta.88. Not deployed and never run on Cloudflare; the deploy is yours to run with your Cloudflare sign-in |
| Design system v0.3: tokens, CSS, primitives, session screen, reference page | research/design-system/src, about 2,000 lines | Type-checks on effect 4.2.0. Contrast check passes 52 pairs and the separator lint passes. Interactions tested in a simulated browser only, never looked at in a real one |
| Architecture sketches: domain, store, scheduler, tools, MCP, agent, website and Workers | research/effect-sketches/src, 11 files | Type-check clean against Alchemy beta.88 and effect 4.2.0 with real packages installed on 2026-12-04. Sketches, not a running app |
| Table migrations for the learner object and D1 | research/table-design, 2 SQL files | Written; I found no record of them being run against a database |
| API export and decision tooling | research/api-ceremony/tools | Runs; rebuilds the index, pre-fills proposals and renders one page per library |
| Cost model | research/cost-model/cost.py | Runs; prices from Cloudflare and Claude pricing pages as of 2026-12-01 |

Only designed so far: the hosted agent, courses and corpus ingestion, and the web app's pages beyond the M0 sign-in check. The M0 spikes (legacy MCP lane in a Durable Object, magic-link sign-in on D1, the Effect UI web app reaching /api) pass locally but haven't run on Cloudflare, and a claude.ai connector signing in through OAuth waits on the deploy.

## Superseded docs and files

These are older versions kept for reference. Read the newer one in each row.

| Older | Replaced by |
| --- | --- |
| Hosted Socratic tutor: design, 2026-11-30 | [Socratic tutor: system design](system-design.md) |
| research/system-design.md, effect.md, alchemy.md, ratstack.md, effect-institute.md and the notes folders | The design docs above, which folded them in. Keep them as background research |
| Effect export index for 4.1.7 (archived) and research/effect-export-index for 4.2.0 | research/api-ceremony, which covers effect 4.2.0 and 28 more libraries |
| The Effect export map tables in [Tutor API design](tutor-api-design.md) | research/api-ceremony/view/effect.md. The doc's adopted patterns and open questions still stand |
| Design system v0.1 in research/design-system/v0.1: Newsreader, Inter and amber, a dark stage, six annotation kinds, a docked rail | v0.3 in research/design-system |
| The first look and feel boards in research/design-system/v0.1/look-and-feel | look-and-feel-v2, which the same [options canvas](look-and-feel-options/) now shows |
| Session layouts A, B and C, and the interface doc's docked conversation rail | The session without a chat panel, decision 11 in DECISIONS.md |
| Mentions of effect 4.1.7, Alchemy beta.87 and a vendored Effect UI | effect 4.2.0, Alchemy 2.0.0-beta.88 and effect/ui |
| research/api-ceremony/sources/system-design@rev23.md | A frozen copy for citing line numbers; the live system design doc is the source of truth |

## Open questions waiting on you

The first one holds up work today. The rest shape later milestones and can wait.

- [ ] **Which library to go through first** in the API walkthrough. The suggestion is Alchemy Cloudflare, since only about 60 of its 3,225 APIs have a proposed use.
- [x] **Whether to merge the newer designs into the system design doc.** The interface doc's changes table and the design system's list in DECISIONS.md are written but not applied, so the system design still shows topics, a Chat page and a docked rail. You said yes on 2026-12-15, and it was merged the same day.
- [x] **Must claude.ai work in the first release?** If yes, OAuth moves into M0 and roughly doubles it (system design, Open decisions). You said yes on 2026-12-15, so OAuth moves into M0.
- [x] **A Durable Object per learner, or Postgres with row-level security?** Everything is designed for Durable Objects; switching later means rewriting the learner store only (system design, Open decisions). You asked for best practice on 2026-12-15, so it stays a Durable Object per learner, with Postgres kept as a fallback behind the learner store.
- [x] **Open source and self-hostable, or hosted only?** If open source, it needs a licence and no stage names or domains in code (system design, Open decisions). You chose open core on 2026-12-16: the code is public and we sell the hosted service.
- [x] **Who pays for generating beats on a public course:** the learner, the owner or us (interface doc, question 7). On 2026-12-15 you said beats can come from our own model or from a learner's connected agent through MCP. On 2026-12-16 you chose a paid plan for beats from our own model, while beats from a learner's own agent stay free.
- [x] **Should course owners see counts** of learners and completion, or nothing (interface doc, question 5). You chose counts only on 2026-12-16: enrolled, active this week and finished, never a learner's answers or levels.
- [x] **Which editions go in the first corpus catalogue,** and should a course hold the original language beside a translation (interface doc, question 6). You chose public-domain translations with standard reference units on 2026-12-16, such as Jowett's Plato with Stephanus numbers. You said on 2026-12-16 that the original language is curated per course, so each course's owner decides whether to carry it.
- [x] **Code morph:** port Effect Institute's renderer to Effect UI, or run it as a React island on the stage (interface doc, question 4). You chose Effect UI on 2026-12-15, so no React island. It's our own renderer built on the design system's pieces, using only Effect Institute's data format, and it comes in M5.
- [x] **Which effect-diagram version to build against,** given its redesign in progress (interface doc, question 3). You said on 2026-12-15 to wait for its release, which should land before code starts.
- [x] **Move to effect 4.2.1,** which is now the newest, or stay on 4.2.0 until the walkthrough is done. You said to move on 2026-12-15.

## In flight and next

Four pieces of work are running or queued, two more finished today, and the build itself starts with the M0 spikes.

**In flight now**

- **Components plan:** written in [Socratic tutor: component plan](component-plan.md), and it waits on your answers.
- **Logic and surfaces replan:** written in [Socratic tutor: component logic and surfaces](component-logic-and-surfaces.md), and it waits on your answers.
- **API walkthrough:** the export is done and waits for your pick of a first library. Two follow-up tasks are on the list for Alchemy Cloudflare and Effect.
- **Mobbin styling research:** starts once the two plans above are back.
- **Merge today's decisions into the system design:** done on 2026-12-15. The system design now has six milestones, M0 to M5, with the web app and stage in M2, courses in M3 and the code morph in M5. On 2026-12-16 it also took in your answers on paid beats, open core, owner counts and the first texts.
- **Move the tutor to effect 4.2.1:** done on 2026-12-15. Every @effect package is at 4.2.1, Alchemy stays at 2.0.0-beta.88, and the design system's saved reference page still shows its 4.2.0 build.

**Next after that**

1. Design the course, corpus and beat tables, which the table design doesn't cover yet.
2. Finish the session screen's keyboard controls and citation chips.
3. Start M0: make a code repository, run the four one-day spikes, then build the Worker, the learner object, personal tokens, OAuth for claude.ai with magic-link web sign-in, and the read and write tools over courses. M0 is done when a course started in Claude Code resumes in a fresh chat two days later with reviews due, and a claude.ai connector carries on the same course.

Nine finished tasks are on the Tasks list waiting for you to mark them done, among them the four research tasks, the table design, the cost doc, the API design doc and the Alchemy move.

You chose on 2026-12-15 to keep this doc current two ways: each task updates its own row when it finishes, and a refresh every Monday, starting 2026-12-21, checks it against the tasks, threads and research files and fixes anything out of date.
