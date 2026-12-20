# Socratic tutor: current state

Last updated Dec 20, 2026

## Where things stand

The tutor has been rebuilt as v3. `code/` is a pnpm and Turborepo monorepo of twenty workspaces, thirteen packages and seven apps, all on Effect 4.2.1, with `effect-diagram` 3.0.0 from npm. An agent connects over MCP, tutors a course, and every check, level and review lands in that learner's own Durable Object, scheduled by FSRS-6. The web app has every page a learner needs, a live session stage, and a public front door with a lesson anyone can try.

Wave 3 and the Effect Diagram 3 lanes (ED3) are merged on `v3-rebuild`. Wave 4 is under way: seven lanes, each on its own branch, building the terminal and iOS apps, code morph and narration, the course studio, billing and the hosted stage, the end-to-end tests and operations, and the landing page with these docs. None of them is merged yet.

The last deploy on record is v2, to the `dev` stage, on 2026-12-17. v3 still needs one; the Wave 4 operations lane prepares it.

## What is built

| Part | Where | What works |
| --- | --- | --- |
| Domain | `packages/domain` | Ids, text checks, events, deciders, level rules and the projection, all pure |
| Contracts and tools | `packages/capability`, `packages/core` | 44 contracts, 38 of them MCP tools; the rest are HTTP only, such as the page's own `submit_answer`. The skill text an agent follows is generated from here |
| Reviews | `packages/scheduler` | FSRS-6 through ts-fsrs 5.4.2, at 0.9 retention with no fuzz, beside the old ladder of 1, 3, 7, 14, 30 and 60 days |
| Learner store | `packages/learner-store` | One Durable Object per learner, SQLite through Drizzle, an outbox, live updates, the diagram repo |
| Accounts | `packages/auth`, `apps/api` | `stp_` tokens with a keyed HMAC, OAuth 2.1 for agents, magic-link sign-in, a D1 directory. Settings, a key vault for a learner's own Anthropic key, step-up, device codes, a sweep and account deletion |
| MCP and API | `apps/api` | Stateless MCP `2026-07-28` at `/mcp`, `/api`, the live socket, reminders and analytics queues, the catalogue and diagram routes |
| Courses | `packages/course` | Shared courses, the corpus engine with search, citation checks, the catalogue API, and the Meno seed (Jowett, 80d to 82e) |
| Hosted agent | `packages/agent` | Our own tutor agent, the beat writer, a Decision grader, entitlement and model access, and the FSRS-6 mastery engine with demotion |
| Diagrams | `packages/diagram` | effect-diagram 3: the tutor's look, engine, story, board, web views and the agent's verbs, with deciders, MCP and HTTP contracts and a store behind them |
| Web app | `apps/web` | Today, Courses, Course, Skill, History, Reader, every Settings tab, and the Session page with its live stage. `/welcome` is the public landing page, with a lesson to try and no account. `/studio` is routed to a stub that the studio lane fills |
| Design system | `packages/design-system` | Tokens, and the primitives on the web and iOS, with Selectable, DragArea and editable code lines. The terminal's primitives are the TUI lane's |
| Components | `packages/ui` | 82 on the web, most on iOS too, and two emails. [The plan](component-plan.md) lists them |
| Gallery | `apps/gallery` | 104 exhibits listed. Every iOS frame draws the real iOS view; terminal frames are mock-ups. Wave 4 adds its own, listed when the lanes merge |
| Wave 4 scaffolds | `packages/media`, `packages/billing`, `apps/tui`, `apps/ios`, `apps/e2e` | Registered in the lint layers with their dependencies installed, for the Wave 4 lanes to fill |
| Infrastructure | `apps/infra` | One Alchemy stack: one hostname per stage, email sending, queues, alerts |

Not built yet: the terminal and iOS apps, billing and the Hosted plan, code morph and narration, the course studio, a page at `/device` where a signed-in learner types a device's code, and a choice of the EU at sign-up. Each is a Wave 4 lane's, except the last two, which no lane has.

## Wave 3 and ED3, by branch

All are merged on `v3-rebuild`.

| Branch | What it did |
| --- | --- |
| `wave3/m1-lifecycle` | The account lifecycle: settings, the key vault, step-up, device codes, the sweep and deletion |
| `wave3/web-wiring` | The multi-screen web app: Courses, Course, Skill, History, Settings and Reader, with lazy routes |
| `wave3/stage-backend` | The interactive session stage: beats, answers, the design system's interactions and the live Session page |
| `wave3/course-backend` | Shared courses, the corpus engine, citation checks and the catalogue API |
| `wave3/agent-fsrs` | The hosted tutor agent, the Decision grader and the FSRS-6 mastery engine |
| `ed3/engine-board` | `@tutor/diagram` on effect-diagram 3: look, engine, story, board, web views and agent verbs |
| `ed3/backend-mcp` | The diagram backend: deciders, a store port, MCP and HTTP contracts, the learner-store repo |
| `ed3/ui-gallery-docs` | `DiagramScene` drawn with effect-diagram 3.0.0, its exhibit, and the docs |

## Wave 4, by lane

Each lane owns its files outright, and [the Wave 4 roadmap](system-design.md#wave-4) says what it delivers.

| Lane | Branch | What it builds |
| --- | --- | --- |
| Integration, end to end and operations | `wave4/integration-e2e-ops` | The core's last contracts, the learner store, the Worker's wiring, workflows, the Alchemy stack, CI and `@tutor/e2e` |
| Terminal app | `wave4/tui-app` | `@tutor/tui` on OpenTUI and `@effect/ui-opentui`, the design system's terminal primitives and the components' terminal views |
| iOS app | `wave4/ios-app` | `@tutor/ios` on `@effect/ui-native` |
| Code morph and narration | `wave4/code-morph-narration` | `@tutor/media`, code morph and narration on one clock, for the web and iOS |
| Studio and corpora | `wave4/studio-corpora` | The course studio at `/studio`, seeds, ingest and embeddings |
| Billing and the hosted stage | `wave4/billing-hosted-stage` | `@tutor/billing`, the Hosted plan, our agent on the stage, and the Session page |
| Landing, showcase and docs | `wave4/landing-showcase-docs` | The landing page at `/welcome` with its lesson, the web routes, the interaction exhibits, and these docs |

## Next

1. Merge the seven Wave 4 branches, list their exhibits in the gallery, and regenerate its manifest.
2. Serve `/device` in the web app, so the terminal app's sign-in can finish, and let a learner choose the EU at sign-up.
3. Deploy v3 to the `dev` stage, then check the first milestone end to end: a course started in Claude Code resumes two days later with its reviews due, and a claude.ai connector, the terminal and the iPhone carry it on.
4. Open the Hosted plan once billing is live, with its price set there.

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
| Look, behaviour and wording rules | [DECISIONS.md](../research/design-system/DECISIONS.md), decisions 1 to 33 | Current, all adopted |
| Courses, corpora and sharing (M3) | [Interface and corpus design](interface-and-corpus-design.md) | Reference; its session screen is superseded |
| Why the data is split the way it is | [Tutor table design](tutor-table-design.md) | Reference; its tables are superseded |
| Effect patterns for the API | [Tutor API design](tutor-api-design.md) | Reference; v3 architecture wins |
| What it costs to run | [Tutor cost at scale](tutor-cost-at-scale.md) | Written for the v2 design on 2026-12-01 |
| Running the checks and deploying | [code/README.md](../../code/README.md) | Current |

## Settled decisions

These are agreed and the code builds on them; newest first. Where a later one replaced an earlier one, the earlier row says so.

| Decision | Where it was decided | Date |
| --- | --- | --- |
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
- **Who builds `/device`.** The API's device codes send a learner there, the web Worker leaves the path to the app, and no Wave 4 lane owns the page.

How an agent hears of an answer given on the page is settled: the page sends it with `submit_answer`, and the agent reads it with the `read_answer` tool.

Earlier questions are all answered, and the answers are rows in the table above.
