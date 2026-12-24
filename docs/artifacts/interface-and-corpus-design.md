# Socratic tutor: interface and corpus design

Written Dec 3, 2026. Status note added Dec 19, 2026

> **Status: the reference for courses and corpora (M3), superseded on the session screen.** Nothing here has a server behind it yet. [v3 architecture](v3-architecture.md) is the record of what runs, and the [system design](system-design.md#courses-corpora-and-beats) has this design merged in.
>
> **What changed:**
>
> - **No conversation rail**, docked or as a bottom sheet (decision 11). The tutor's words are captions on the stage, and the learner answers on the stage or in a bar that only waits.
> - **No HTML artifacts** (decision 32). A picture is always our own drawing, made from data the agent sends, so there is no iframe, no `tutor` bridge, no second domain and no artifact Worker. Skip "Agent-written artifacts" under Safety and the Artifact rows in the tables.
> - The stage is light (decision 4).
> - `show_beat`, `update_stage`, `find_beats` and the course and corpus tools aren't among v3's 17 tools. `read_answer` won't come back: nothing polls for an answer.
> - Everything is on effect 4.2.1, with `effect-diagram` 3.0.0 from npm via `@tutor/diagram`.
>
> **Open questions, answered:** which effect-diagram to use (3: 3.0.0 from npm), the code morph (4: our own, in Effect UI), what owners see (5: counts only), the first editions (6: public-domain translations with standard references, and each owner decides about the original language), and who pays for beats (7: free from your own agent, a paid plan for ours). How claude.ai shows an MCP App (1) is still open. Question 2 went away with `read_answer`.
>
> **Already built from this design:** the components for sources, courses, sharing and the reader in `@tutor/ui`, and the reference splitter and citation check in [`passage/refs.logic.ts`](../../code/packages/ui/src/passage/refs.logic.ts).

## Summary

The tutor becomes an alternative frontend for learning that any agent can drive. A session runs on a fullscreen **stage** beside a conversation rail. The agent (Claude in claude.ai, Claude Code, or our own hosted agent) sends the stage short **beats**: a line of explanation, a visual that changes as the words appear, then a question. The learner answers by typing or by acting on the visual, and the agent picks the next beat.

- **Visuals** are free-form like Claude's artifacts (agent-written HTML and SVG in a sandbox), with [effect-diagram](https://github.com/mannyc2/effect-diagram) supported natively for diagrams that are checked, animated and pressable.
- **Courses** are what people own and share: a course holds its corpus (the source texts), its skill map and its saved beats. A course is private, link-only or public, and anyone can copy one. Progress and conversations stay with each learner.
- **Corpora** are added by the learner or fetched by the agent, split into the text's own reference units (Stephanus numbers for Plato), indexed for search, and cited in every beat that leans on them. A text used by many courses is stored once.
- **Text first.** Words stream in and steps fire as they appear; narration is added later on the same clock.
- **Portable data.** Beats, courses and corpora are plain, schema-checked data that work in our site, in claude.ai and in Claude Code, and export as a bundle.

It builds on the system design (the Learner Durable Object, skill levels 0 to 5, spaced review, MCP server) and changes it in the places listed under Changes to the system design.

## At a glance

*Diagram: Any agent drives one stage; shared and private data stay apart (How the pieces fit · 3 agents, 1 service, 2 stores and the stage)*

Every agent calls the same toolkit, every beat passes one check before it reaches the stage, and a shared course never holds anyone's progress.

## The session screen

A session is one page with three regions. The stage is the point of the page; everything else folds away.

| Region | What it holds | Behaviour |
| --- | --- | --- |
| Stage | The current beat's visual: an artifact, an effect-diagram board, a passage or morphing code | Fills the screen. Steps fire as the beat's words appear. Learner can press, drag, highlight or edit where the beat allows |
| Conversation rail | The beat's words streaming in with the current word lit, the question, the learner's input, earlier beats above | Docked right on desktop, a bottom sheet on a phone. Collapses to captions over the stage |
| Sources drawer | Every passage the beat cites, with its reference (Meno 82b) and a link into the full text | Opens from a citation in the rail or a passage on the stage |

Around the session sit the pages the system design already plans, renamed around courses: Today (due reviews across courses), Course (skill map, sources, saved beats, sharing), Skill, History and Settings.

**Controls.** Space plays and pauses a beat; arrow keys step back and forward through its steps; earlier beats replay from the rail. Every visual is a pure function of (beat, step), as in Effect Institute, so scrubbing and replay come free.

**Text clock.** A beat's words reveal at reading pace (about 250 words a minute, adjustable) or as fast as the agent streams them, whichever is slower, and a step fires when its trigger word is revealed. Narration later swaps the clock for audio with word timings (ElevenLabs returns timings with the audio, as Effect Institute does; Wave 8 removed our unused adapters for it) without changing beats.

## What the stage shows

Everything the stage shows arrives as a **beat**: words, one stage scene, cues tied to the words, and usually a question. The format borrows Effect Institute's lesson shape (transcript plus word-triggered steps over a visual), with the visual opened up to anything an agent can write.

```ts
// packages/domain/src/Beat.ts (sketch, not type-checked)
class Beat extends Schema.Class<Beat>("Beat")({
  id: BeatId,
  course: CourseRef,              // course + version the beat belongs to
  skills: Schema.Array(SkillId),  // what it teaches or checks
  words: Schema.String,           // Markdown; [[Meno 82b]] marks a citation
  stage: Stage,                   // one of the four kinds below
  cues: Schema.Array(Cue),        // { on: word, nth?, offset? } -> what changes
  ask: Schema.optional(Ask),      // { prompt, answer: "text" | "choice" | "stage", choices? }
}) {}

const Stage = Schema.Union([Artifact, Diagram, Passage, CodeMorph])
```

| Stage kind | Written as | Rendered by | Best for |
| --- | --- | --- | --- |
| Artifact | HTML, SVG and JS the agent writes, like a Claude artifact | A sandboxed iframe on a separate origin, with a small `tutor` bridge for steps and answers | Anything without a ready component: simulations, custom charts, games |
| Diagram | An effect-diagram model (any of its 33 types) or Mermaid text, plus an optional Score | effect-diagram's Board on Effect UI: steps, zoom, press, drag | Arguments, processes, timelines, concept maps, sequences, charts |
| Passage | Corpus references plus annotations (mark, focus, underline, note) | Our own Effect UI component | Close reading: point at the line in the Meno while explaining it |
| Code morph | Effect Institute's animation tree (lines, slots) | A port of its code renderer | Programming topics; later milestone, artifacts cover it until then |

**effect-diagram is the native visual.** Its Score is already Effect Institute's idea generalised: cues that edit, light, pin, restyle or move the camera, each anchored on a time, the end of another cue, or a word of a script as it is said. A diagram beat's cues are its Score. `Flowchart.check` and `Score.resolve` return problems with the fixing JSON Patch, which go straight back to the agent.

**Every beat is checked before it plays,** the way Effect Institute's compiler checks lessons: the schema decodes, every cue word occurs in `words`, every citation resolves to a passage in the course's corpus, a diagram has no problems, an artifact is under its size limit and loads no blocked origins. A failed check returns the problems as the tool result so the agent fixes and resends; nothing half-built reaches the learner.

**Saved beats.** A beat that played well (the learner answered and no fix was needed) is stored against its skill. The agent can reuse it next time instead of writing a new one, and a course owner can pin the best ones into the course.

## Answering on the stage

A question can be answered in the rail or on the stage itself, and the agent receives exactly what the learner did as structured data. The beat's `ask.answer` says which: `text`, `choice`, or `stage`.

| Stage kind | What the learner can do | What the agent receives |
| --- | --- | --- |
| Diagram | Press a part, drag it to a place or reorder it, reconnect a line (effect-diagram's Board and drag module) | `{ kind: "press", part: "node:p2" }`, `{ kind: "drag", part, to }`, or the edited model as a JSON Patch |
| Passage | Highlight a span | `{ kind: "highlight", ref: "Meno 85c", text }` |
| Artifact | Whatever the artifact offers, sent through `tutor.answer(value)` | The value, checked against the schema the beat declared in `ask` |
| Code morph | Edit a line | The edited code |

Every answer is an event in the learner's Durable Object, next to the existing checks, so `record_check` can cite it and History can replay it. A typed answer and a stage answer can come together ("this premise, because...").

**What this does to the Socratic loop.** The loop stays explain, ask, answer, judge, next. What changes is that the agent can ask questions that are hard to ask in prose. In the Meno, the agent keeps the learner's own argument on the stage as a map: each answer adds or strikes a premise, and the question becomes "press the premise you'd give up". Shown a contradiction they built themselves, learners reach the elenchus Plato describes rather than being told about it.

## Any agent can drive it

The tutor service owns the data and the stage; agents only call tools. One toolkit serves all three ways in: the MCP server exposes it to outside agents, and our hosted agent calls the same handlers in process.

| Where the learner is | Who tutors | Where the stage shows | How answers get back |
| --- | --- | --- | --- |
| Our site | Our hosted agent and harness | Fullscreen session page | Directly, as events the agent reads in its loop |
| claude.ai or Claude Desktop | Claude, through our MCP connector | Inline as an MCP App (the `show_beat` tool's UI resource), with a link to open the same session fullscreen on our site | The app calls our tools from the iframe, or the learner answers in the chat; Claude reads them with `read_answer` |
| Claude Code | Claude Code, through the same connector plus a skill | Our session page in a browser tab (Claude Code shows tool results as text, not app UI) | Learner acts on the page; Claude Code calls `read_answer` |

The MCP docs list Claude and Claude Desktop as MCP Apps hosts: an app is a sandboxed iframe that can receive the tool's input and result, call server tools and send messages. Claude Code calls the tool as text. Whether Claude can show an app large or fullscreen wasn't confirmed, which is why every beat also has a session URL on our site.

### New tools

| Tool | Does | Scope |
| --- | --- | --- |
| `show_beat` | Checks a beat and plays it; returns problems to fix, or the beat id and session URL | `tutor:write` |
| `update_stage` | Patches the current scene (JSON Patch), for a stage that changes as the learner answers | `tutor:write` |
| `read_answer` | Returns the learner's answer to a beat, waiting up to a set time | `tutor:read` |
| `find_beats` | Saved beats for a skill, best first, so the agent can reuse one | `tutor:read` |
| `create_course` / `copy_course` | Makes a course, or copies a shared one into the learner's account | `tutor:manage` |
| `add_source` | Adds a text to a course's corpus from an upload, a URL or a known catalogue entry; returns a job id | `tutor:manage` |
| `search_corpus` / `get_passage` | Finds passages by meaning or words; fetches one by its reference | `tutor:read` |

The system design's session and check tools (`start_session`, `record_check` and the rest) stay as they are, with a course added to their arguments.

**Portable by design.** Beats, courses and corpora are Effect Schemas published as JSON Schema, so any harness can produce and read them, and a course exports as one bundle (manifest, corpus text, skill map, saved beats).

## Courses

A course is the unit people own, share and copy. It holds what is the same for every learner; everything about one learner stays in that learner's Durable Object.

| Part | In the course | In the learner's Durable Object |
| --- | --- | --- |
| Corpus | The source texts, with their reference scheme and licence | Highlights and notes on passages |
| Skill map | The skills, their order and prerequisites | Levels 0 to 5, review schedule, personal edits on top of the course map |
| Beats | Saved and pinned beats | Which beats they saw, and their answers |
| Conversation | Nothing | Sessions and messages |

**Visibility.** The owner sets a course to private, link-only (anyone with the link can view and copy) or public (listed and searchable). A learner who starts a shared course gets an enrolment in their own Durable Object; nothing they do is visible to the owner, beyond counts the owner may see (learners, completion) if we add them.

**Versions.** Each publish makes an immutable course version. Enrolments pin a version, so an owner's edits never change a course under a learner mid-way; the learner is offered the new version and keeps their levels for skills that still exist.

**Copying.** Copying a course makes a new course with `copiedFrom`, owned by the copier, pointing at the same stored texts and beats. Nothing is duplicated until the copy changes it.

**Where it lives.** Course and version records, sources and beat metadata in D1; corpus text and beat bodies in R2 under their SHA-256, so a text used by many courses is stored once without a public directory; search indexes per corpus (below).

## Corpora

A corpus is the set of texts a course is about, split into the units people cite. When a course has no corpus yet, the agent finds a good edition and adds it; when that exact text is already stored, it is reused.

**Adding a source** (`add_source`, run as a background job the agent can poll):

1. **Take it in:** a learner's upload, a URL, or an entry from a small catalogue of known editions we maintain parsers for.
2. **Reuse if present:** hash the normalised text; a match points the course at the stored copy and skips the rest.
3. **Normalise:** HTML, EPUB, PDF text or TEI XML into one structured form (work, divisions, paragraphs, line numbers where they exist).
4. **Split into reference units:** the text's own scheme where it has one (Stephanus pages and letters for Plato, Bekker numbers for Aristotle, book and line for epics, chapter and verse), otherwise heading path plus paragraph number.
5. **Chunk and index:** chunks that never cross a unit boundary, indexed for words (SQLite full-text search in D1) and for meaning (Cloudflare Vectorize), each chunk carrying its references.
6. **Ready:** the course version lists the source with its edition, translator, licence and provenance.

The catalogue prefers editions that carry canonical references in the text (Perseus TEI for Greek and Latin is the likely first entry). An edition without them still works, cited by paragraph.

**Citations.** The agent writes `[[Meno 82b]]` or `[[Meno 82b-c]]` in a beat's words. The check resolves every one against the corpus and refuses the beat if any fails. A quoted phrase next to a citation must appear in the cited passage, which stops invented quotes. The rail shows each citation as a chip; pressing it opens the passage in the sources drawer or on the stage.

**Retrieval for the agent.** `search_corpus` returns passages with references, ranked by both indexes. Passages go back to the agent marked as source text, never as instructions (see Safety).

## Safety

Three new risks come with this design: agent-written code runs in learners' browsers, uploaded and fetched texts reach the agent, and shared courses carry one person's content to others.

**Agent-written artifacts.**

- Served from a separate origin used for nothing else, in an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`, so it has no cookies, storage or access to the app.
- A strict Content Security Policy: no network requests except a short list of script CDNs, no forms, no top-level navigation.
- The `tutor` bridge is the only channel: it receives step numbers and sends one answer per ask, checked against the beat's schema. The parent checks the message origin.
- Size limit per artifact, and the same limits apply when the artifact runs as an MCP App inside Claude.

**Untrusted source text.** Corpus passages and uploaded files are data, never instructions. They reach the agent wrapped and labelled as source text, as the system design's injection section already does for learner notes. The fetcher behind `add_source` runs on our server with size and type limits and no credentials, and a source the agent found by search is shown to the learner before it joins a shared course.

**Shared courses.**

- Each source carries its licence and provenance. Public-domain and openly licensed texts can go into any course.
- An upload is private to its owner by default. Before a course with such a source goes link-only or public, the owner is asked whether they have the right to share it; if they don't confirm, that source stays out of the shared version (learners see its citations but not its text).
- Public listing runs a content check on the course and its saved beats, and every shared course has a report button and a takedown path.

## Changes to the system design

Nothing here replaces the Learner Durable Object, the level rules, spaced review or MCP auth. These are the places the "Socratic tutor: system design" doc changes when the two are merged.

| Area | System design today | With this design |
| --- | --- | --- |
| Product shape | A dashboard plus tutoring inside the learner's own agent; hosted agent optional (M4) | The tutor is a frontend any agent drives. Our session page and stage are core; the hosted agent stays optional |
| Topics | A learner's topics and skill map, edited with `edit_skill_map` | Courses: owned, versioned, shareable. The course holds the skill map template; the learner's object holds levels and personal edits on top |
| Pages | Today, Topic, Skill, History, Settings, Chat | Today, Course, Skill, History, Settings, and a Session page (stage, rail, sources) replacing Chat |
| MCP tools | Session, check and map tools | Plus `show_beat` (with an MCP App UI), `update_stage`, `read_answer`, `find_beats`, course and corpus tools; existing tools take a course |
| Storage | Learner Durable Objects, D1 for platform records | Plus D1 tables for courses, versions, sources, chunks (full-text) and beats; an R2 bucket for texts and beat bodies; a Vectorize index; a background ingestion job |
| Frontend dependencies | `effect/ui` in effect 4.2.0 | Plus effect-diagram (0.1.0-beta.0, built against an `@effect/ui` snapshot, so it must be checked against `effect/ui` in 4.2.0) |
| Infrastructure (Alchemy) | API Worker, web Worker, Durable Objects, D1 | Plus the R2 bucket, the Vectorize index, and a separate Worker and domain for artifacts |
| Injection defences | Learner-written text is untrusted | Corpus passages and uploads join the untrusted inputs |
| Export | A learner's data | Plus course bundles (manifest, corpus, skill map, beats) |
| Cost | Per-learner storage and MCP traffic | Plus beat generation tokens (longer outputs), Vectorize queries and R2 storage; saved beats offset generation |

## Open questions

1. Can Claude show an MCP App large or fullscreen? The docs read don't say; the session URL on our site is the fallback until we know.
2. How long can a tool call wait inside claude.ai before it times out? That sets how `read_answer` waits; until then it returns quickly and the agent asks again.
3. Which effect-diagram to build against, given the redesign in progress, and does its board run on `effect/ui` in effect 4.2.0 as well as on the snapshot it was tested with?
4. The code morph: port Effect Institute's React renderer to Effect UI, or run it as a React island on the stage?
5. Should owners of shared courses see aggregate counts (learners, completion), or nothing?
6. Which editions go in the first catalogue, and should a course hold both the original language and a translation, cross-referenced by the same references?
7. On our site, who pays for generating beats when someone studies a public course: the learner, the owner, or us?

## Sources

- [Effect Institute](https://github.com/kitlangton/effect-institute), read at commit 4826cce (2026-11-27); review notes in `research/effect-institute.md` in this project's files.
- [effect-diagram](https://github.com/mannyc2/effect-diagram), read at 0.1.0-beta.0 (commit 9fed63d, 2026-12-01): README, docs/GUIDE.md, docs/cli.md, docs/ui.md.
- [MCP Apps quickstart](https://claude.com/docs/connectors/building/mcp-apps/quickstart.md) (Claude docs) and [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview.md) (MCP docs).
- "Socratic tutor: system design" (Claude Doc) and the research files in this project.
