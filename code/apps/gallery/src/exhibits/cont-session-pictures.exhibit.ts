/** Pictures the tutor makes: a diagram, and one put together from our own blocks. */
import type {
  ArtifactBlocks,
  ArtifactSceneOptions,
  ArtifactState,
  DiagramModel,
  DiagramSceneOptions,
  DiagramState
} from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { ArtifactScene, DiagramScene, type DiagramSceneWebOptions } from "@tutor/ui/session-stage/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { menuOf, pickAxis, pickedIn, picking } from "./cont-session-samples.ts"

const diagram: DiagramModel = {
  _tag: "Diagram",
  label: "How opinion becomes knowledge",
  nodes: [
    { id: "opinion", text: "True opinion", madeBy: "source" },
    { id: "why", text: "Working out why", madeBy: "source" },
    { id: "questions", text: "Socrates' questions", madeBy: "tutor" },
    { id: "knowledge", text: "Knowledge", madeBy: "source" }
  ],
  edges: [
    { from: "opinion", to: "why" },
    { from: "questions", to: "why" },
    { from: "why", to: "knowledge" }
  ],
  outline: [
    { text: "A true opinion can be right by luck", depth: 0 },
    { text: "Working out why it's true ties it down", depth: 0 },
    { text: "Socrates does this by asking questions", depth: 1 },
    { text: "Once it's tied down, it's knowledge", depth: 0 }
  ],
  signals: { why: { link: "link1" }, "why>knowledge": { link: "link1" } }
}

const diagramState = (state: string): DiagramState =>
  state === "loading"
    ? { _tag: "Loading" }
    : state === "check-failed"
      ? { _tag: "CheckFailed", diagram }
      : { _tag: "Ready", diagram }

const diagramSample = (ctx: Ctx): DiagramSceneOptions<Sync> => ({
  key: ctx.key("diagram"),
  label: diagram.label,
  diagram: diagramState(ctx.state),
  state: ctx.state === "answering" ? "answering" : "focusing",
  selectedId: pickedIn(ctx),
  onPress: picking(ctx),
  menu: menuOf(ctx),
  outlineOpen: ctx.variants["outline"] === "open",
  onToggleOutline: (open) => ctx.pick("outline", open ? "open" : "closed")
})

/** Both ways to draw it. A part with a menu needs our graph, so the menus go with it. */
const diagramOnWeb = (ctx: Ctx): DiagramSceneWebOptions<Sync> => {
  const sample = diagramSample(ctx)
  return ctx.variants["renderer"] === "graph" ? { ...sample, renderer: "graph" } : { ...sample, menu: undefined }
}

export const diagramSceneExhibit = defineExhibit({
  id: "diagram-scene",
  title: "Diagram scene",
  group: "Session",
  summary: "A diagram from a plain model, with the same thing in words. The words stand in when it can't be drawn.",
  code: [
    'DiagramScene(h, { key: "diagram", label, diagram: { _tag: "Ready", diagram }, outlineOpen, onToggleOutline })'
  ],
  variants: [
    axis("renderer", "Drawn by", { "effect-diagram": "Effect Diagram v3", graph: "Graph fallback" }),
    axis("outline", "In words", { closed: "Closed", open: "Open" }),
    pickAxis("picked", "Pressed", [{ value: "why", label: "Working out why" }])
  ],
  states: {
    ready: ["Ready", "The tutor points at one step, so the rest steps back."],
    answering: ["Answering", "Every box can be pressed as an answer, so it's our own graph."],
    loading: ["Loading", "It holds the space."],
    "check-failed": ["Check failed", "The words take the drawing's place."]
  },
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => DiagramScene(h, diagramOnWeb(ctx)),
  renderNative: (h, ctx) => Ios.DiagramScene(h, diagramSample(ctx))
})

const recall = Array.from({ length: 41 }, (_, i) => ({ x: i / 4, y: Math.pow(0.9, i / 4 / 3) }))

/** One of each block. */
const artifact: ArtifactBlocks = {
  _tag: "ArtifactBlocks",
  label: "How a skill fades",
  blocks: [
    {
      _tag: "Prose",
      id: "intro",
      says: ["After a check, ", { text: "the chance you recall it", signal: { link: "link1" } }, " falls day by day."]
    },
    {
      _tag: "LinePlot",
      id: "curve",
      label: "The chance of recalling it falls from 100% to 70% over 10 days",
      x: { from: 0, to: 10 },
      y: { from: 0.5, to: 1 },
      points: recall,
      target: { at: 0.9, label: "90%" },
      marks: [{ x: 3, y: 0.9, form: "ring", attention: true }],
      ticks: [
        { at: 0, label: "Today" },
        { at: 10, label: "Day 10" }
      ]
    },
    {
      _tag: "Facts",
      id: "facts",
      facts: [
        { label: "Falls to 90%", value: "Day 3" },
        { label: "Next review", value: "Tuesday" }
      ]
    },
    { _tag: "Quote", id: "quote", text: "They run away out of the soul, until one ties them down.", from: "Meno 98a" },
    {
      _tag: "Code",
      id: "code",
      label: "The same as code",
      firstLine: 1,
      lines: [
        {
          tokens: [
            { kind: "keyword", text: "const" },
            { kind: "plain", text: " chance = 0.965 ** days" }
          ]
        }
      ]
    },
    {
      _tag: "BarPlot",
      id: "bars",
      label: "Reviews over the next three days",
      bars: [
        { key: "sat", value: 4, tick: "Sat", words: "Saturday, 4 reviews", current: true },
        { key: "sun", value: 2, tick: "Sun", words: "Sunday, 2 reviews" },
        { key: "mon", value: 6, tick: "Mon", words: "Monday, 6 reviews" }
      ]
    },
    {
      _tag: "Graph",
      id: "graph",
      label: "What a review does",
      nodes: [
        { id: "check", text: "A correct check", madeBy: "tutor" },
        { id: "later", text: "A longer wait", madeBy: "tutor" }
      ],
      edges: [{ from: "check", to: "later" }]
    },
    {
      _tag: "Choice",
      id: "when",
      prompt: "When is the best time to review it?",
      choices: [
        { value: "now", label: "Today", detail: "While you still know it" },
        { value: "ring", label: "At the ring", detail: "Just as it starts to fade" },
        { value: "end", label: "After day 10", detail: "Once you've nearly lost it" }
      ]
    }
  ]
}

const artifactState = (ctx: Ctx): ArtifactState<Sync> => {
  if (ctx.state === "loading") return { _tag: "Loading" }
  if (ctx.state === "failed") return { _tag: "Failed", onRetry: ctx.to("ready") }
  return { _tag: ctx.state === "answered" ? "Answered" : "Ready", artifact }
}

const artifactSample = (ctx: Ctx): ArtifactSceneOptions<Sync> => {
  const answer = pickedIn(ctx, "answer") ?? (ctx.state === "answered" ? "ring" : undefined)
  const small = ctx.surface === "mcp-inline" || ctx.variants["size"] === "inline"
  return {
    key: ctx.key("artifact"),
    label: artifact.label,
    size: small ? "inline" : "full",
    artifact: artifactState(ctx),
    answers: answer === undefined ? {} : { when: answer },
    onAnswer: (_block, value) => picking(ctx, "answer")(value)
  }
}

export const artifactSceneExhibit = defineExhibit({
  id: "artifact-scene",
  title: "Artifact scene",
  group: "Session",
  summary: "A picture the tutor puts together from our own blocks. It can't hold HTML, so it's native everywhere.",
  code: [
    'ArtifactScene(h, { key: "artifact", label, size: "full", artifact: { _tag: "Ready", artifact }, answers, onAnswer })'
  ],
  variants: [
    axis("size", "Size", { full: "Full", inline: "Inline" }),
    pickAxis("answer", "Answer", [{ value: "ring", label: "At the ring" }])
  ],
  states: {
    ready: ["Ready", "One of each block, with a question at the end."],
    answered: ["Answered", "The answer is the learner's own, and can't change."],
    loading: ["Loading", "It holds the space."],
    failed: ["Failed", "It says so, with a way to try again."]
  },
  defaultViewport: "desktop",
  ...drawn(ArtifactScene<Sync>, Ios.ArtifactScene, artifactSample)
})
