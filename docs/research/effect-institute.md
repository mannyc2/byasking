# Effect Institute review, for the Socratic tutor's interface

Thread: "Design a tutoring interface with generative UI and a corpus" · 2026-12-04
Source: github.com/kitlangton/effect-institute, cloned at commit 4826cce (2026-11-27, "upgrade motion to 14"), 9 commits, MIT. Live at www.effect.institute. Everything below was read in the repo (README, docs/animation-*.md, src/lib/content, src/lib/animated-code, src/components/narrated, src/atoms, src/worker.ts, wrangler.jsonc, content/). Lines marked *inferred* are my reading, not stated in the repo.

## 1. What it is, in one paragraph

Voice-narrated lessons. Left column: the transcript, highlighted word by word as the audio plays. Right panel: code that morphs in step with the narration, or a "step-driven" interactive visual (PixiJS/SVG/Motion) whose state changes on spoken words. It is **not generative at runtime**: every lesson is hand-authored in a TypeScript DSL, compiled at build time to JSON, voiced (recorded or ElevenLabs TTS), and served as static files from a Cloudflare Worker. No accounts, no database, no runtime keys. Progress lives in localStorage.

What makes it relevant is not runtime generation but the **shape of its lesson format**: a lesson is pure data (transcript + declarative animation tree + word-triggered steps), validated by a compiler, rendered by a dumb player. That is exactly the shape an agent can emit. The format is a ready-made "generative UI protocol" that nobody has wired to a model yet.

## 2. Stack

| Layer | Choice (versions from package.json) |
| --- | --- |
| App | TanStack Start 1.169 + React 19.3, Vite 8.4, Tailwind 4.3 |
| State | effect 4.1.7 `effect/reactivity` Atoms + `@effect/atom-react` 4.1.7 (not Effect UI) |
| Visuals | PixiJS 8.23 (GPU node diagrams), Motion 14, Shiki 4.6 (highlighting), Tone.js (sound effects), Radix bits, Phosphor icons, NumberFlow |
| Hosting | One Cloudflare Worker (`src/worker.ts`) with static assets; serves `/content/*` itself because static assets lack byte-range support (audio seeking) |
| Authoring | Bun CLI `bun narrate …`, dev-only recording bar, ffmpeg pipeline, ElevenLabs `text-to-speech/{voice}/with-timestamps` and forced alignment |
| Checks | TypeScript 7 via effect-tsgo, Biome, Vitest 5, a dist check that fails if authoring code reaches production |

Note for us: the tutor's design picks **Effect UI (`effect/ui` in 4.2.0)**, which is not React. Effect Institute's renderers (Pixi stage, Motion, NeoCodeBlock) are React components. Copying them means either a React island inside Effect UI, or choosing React + Atom for the explainer stage. *Inferred:* the stage is the one place a React island is worth it.

## 3. The lesson format (the part worth stealing)

Hierarchy: `chapter` → `group` → `section`. A **section** is:

```ts
section("my-section", {
  transcript: `Markdown, with **bold** and \`code\``,   // what is said
  code: { animation, base?, flow },                    // morphing code, or
  component: { name, base?, flow },                    // a registered visual with JSON state
  glossary?: { word: definition },                     // hover definitions on transcript words
  links?: { word: url },
})
```

**Animation tree** (`src/lib/animated-code/animation`): an algebraic data type.
- `text`, `empty`, `line(id, content)`, `stack(...)` (vertical), `concat(...)` (horizontal), `section(ns, …)` (ID namespace), `code(indent)` template tag.
- `slot(name, { valueA, valueB })` is a choice point; `slot.optional` starts hidden. Snapshots pick slot values; the renderer diffs by stable line and part IDs so text **morphs** instead of crossfading.

**Flow** (`src/lib/animated-code/flow`): a list of steps, each fired when the narration reaches a word.
- `on("word", { nth, after, offset })` then `.slots({...})` or `.state({...})` (persist forward), `.focus(...)` (dim others, line or token level), and annotations: `.cursor`, `.bright`, `.glow`, `.squiggle`, `.mark`, `.burst(emoji)`, `.status(running|error…)`, `.say(text)` speech bubble, `.sound(name)` from 19 named sounds.
- Annotations are Effect Schema `TaggedClass`es (`Mark`, `Glow`, `Status`, `Spotlight`, `Cursor`…). Targets are text patterns with smart word-boundary matching.

**Step-driven components**: a registry of 15 React components (`componentRegistry.ts` plus a name allow-list in `narrated-components.ts`), lazy-loaded. Each receives `{ state, step, totalSteps }` and nothing else. The lesson only supplies JSON state per step, e.g.

```ts
component: { name: "EffectFailDemo",
  base: { show: false, mode: "sync", syncState: "idle", asyncState: "idle" },
  flow: [ on("throws").state({ syncState: "failed" }), on("delay").state({ mode: "async" }), … ] }
```

**Compiler** (`src/lib/content/compile.ts`, `bun narrate build`): validates every trigger word exists in the transcript, every annotation pattern matches the code at that step, every line ID and slot exists; warns on unstable slots; emits per-section JSON (`CompiledSection`, `CodeSlideshow` wire format in `slideshow.ts`: a template of lines stored once plus a small per-frame state). Content-hashed file names. Commit #6 made the renderer read **only** compiled output.

**Clock**: `createStepAtom` (src/atoms/narration.ts) maps audio `currentTime` against step start times from `<section>.timings.json` to a step index. Everything visual is a pure function of (compiled section, step index). Scrubbing, pausing and replay come free.

**Timings**: ElevenLabs TTS-with-timestamps returns audio plus character timings; or forced alignment of a recorded take; or an estimate from duration when no key. Timings carry a hash of the transcript, so stale timings are detected.

## 4. Player UX details worth copying

- Two-pane desktop layout: transcript column with the active section expanded and karaoke word highlight; sticky visual panel. Separate mobile layout.
- Sections are short (roughly 20 to 60 seconds of speech, *inferred* from the content), each with a completion ring, "press space" prompts for next section and next chapter, hotkeys, an outline mode.
- Glossary words show definitions on hover; links on words.
- Sound design (Tone.js) and particle bursts as feedback.
- A "feedback" affordance per section (SectionContextMenu, FeedbackTicker).

## 5. What it does not have

- No learner model, no questions, no checking of understanding. It is a lecture with great visuals: passive, linear, one voice.
- No runtime generation, no agent, no backend, no accounts.
- No source texts or citations; content is the author's.
- Visuals are a closed set of hand-built components. A new kind of diagram means new React code.

## 6. What this means for the tutor

1. **Use the format as the agent's output language.** Socratic tutoring inverts Effect Institute: short explanation, then a question, then the learner's answer drives the next move. But each "explain" beat can be an Effect Institute section: a transcript plus a flow over a stage. An agent can emit that as JSON, the server compiles and validates it exactly as `bun narrate build` does (unknown words, unmatched patterns and bad slots are rejected and sent back to the model to fix), and the client plays it. The compiler doubles as the guardrail for generated UI.
2. **Replace the audio clock with a stream clock.** Steps fire on words; with generated text the "word reached" signal can come from (a) TTS with timestamps (ElevenLabs returns timings with the audio, as the repo already does), or (b) text streaming without voice, where a step fires when its trigger word has been revealed. Same step-index model, different time source.
3. **A component catalog, not free-form code, as the default.** The registry pattern (name allow-list + JSON state schema per component) is the safe, high-polish path: the model picks `ArgumentMap`, `Timeline`, `CodeMorph`, `ConceptGraph`, `Passage`… and supplies state. Each component's state schema becomes part of the tool definition. A sandboxed-iframe escape hatch (model-written SVG/HTML) can cover what the catalog lacks, at lower polish and higher risk.
4. **Morphing code is reusable as is** for programming topics: the animation ADT, `CodeSlideshow` wire format and NeoCodeBlock renderer are self-contained (src/lib/animated-code, src/lib/neo-code-block), MIT.
5. **Text-target annotations generalise to prose.** `mark`, `bright`, `focus`, `squiggle` over code is the same operation as highlighting a phrase in a passage of Plato. A `Passage` stage component that renders a corpus excerpt and accepts the same annotation set gives "point at the text while explaining it", with citations built in.
6. **Pre-authored and generated lessons can share one player.** A curated corpus or course could ship authored sections (like Effect Institute itself), and the tutor generates the rest on the fly in the same format.
7. **Static delivery still matters.** Generated sections that are good can be cached and reused across learners (content-hashed, like the repo's build output), which cuts model cost for popular topics. *Inferred*.

## 7. Risks and costs

- TTS cost and latency for live narration (ElevenLabs per character); text-only mode needs to be first-class.
- The authoring DSL is designed for a human with a CLI feedback loop; a model needs the same loop (compile errors returned to it). Budget a retry or two per generated beat.
- PixiJS components are heavy to write; the catalog grows slowly. Start with a handful of general components.
- React vs Effect UI mismatch noted in section 2.
- The repo pins effect 4.1.7; the tutor is moving to 4.2.0. Atom APIs carried over unchanged per the 4.2.0 export index (research/effect-export-index), *inferred* safe.
