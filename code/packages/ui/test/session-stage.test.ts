import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Layer, Option, Schema } from "effect"
import { Route, Router, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as logic from "../src/session-stage.logic.ts"
import * as native from "../src/session-stage.native.ts"
import * as web from "../src/session-stage.web.ts"

const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

/* ---- a lesson ---- */

const argument: logic.ArgumentMapScene = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    { id: "p1", text: "You either know it or you do not.", madeBy: "source" },
    { id: "p2", text: "If you know it, you need not inquire.", madeBy: "source", signal: { link: "link1" } },
    { id: "p3", text: "He leaves out half knowing.", madeBy: "tutor", name: "this reading" }
  ],
  conclusion: { id: "end", text: "So inquiry is impossible.", madeBy: "source" },
  additions: [
    {
      under: "p1",
      part: { id: "mine", text: "The word on the tip of my tongue.", madeBy: "learner", signal: { link: "link2" } }
    }
  ]
}

const code: logic.CodeWalkScene = {
  _tag: "CodeWalk",
  label: "When a review comes next",
  firstLine: 12,
  lines: ["const next = () => {", "  return strength * 2", "}"].map((text) => ({ tokens: [{ kind: "plain", text }] })),
  note: { line: 13, part: { id: "note", text: "This doubles the wait.", madeBy: "tutor" } }
}

const artifact: logic.ArtifactBlocks = {
  _tag: "ArtifactBlocks",
  label: "How a skill fades",
  blocks: [
    { _tag: "Prose", id: "prose", says: ["It falls ", { text: "day by day", signal: { link: "link1" } }, "."] },
    { _tag: "Quote", id: "quote", text: "They run away out of the soul.", from: "Meno 98a" },
    { _tag: "Code", id: "code", label: "The same as code", firstLine: 1, lines: code.lines },
    {
      _tag: "LinePlot",
      id: "line",
      label: "The chance falls",
      x: { from: 0, to: 1 },
      y: { from: 0, to: 1 },
      points: [
        { x: 0, y: 1 },
        { x: 1, y: 0.5 }
      ]
    },
    { _tag: "BarPlot", id: "bars", label: "Reviews", bars: [{ key: "sat", value: 4, words: "Saturday, 4 reviews" }] },
    {
      _tag: "Graph",
      id: "graph",
      label: "What a review does",
      nodes: [
        { id: "a", text: "A correct check", madeBy: "tutor" },
        { id: "b", text: "A longer wait", madeBy: "tutor" }
      ],
      edges: [{ from: "a", to: "b" }]
    },
    { _tag: "Facts", id: "facts", facts: [{ label: "Falls to 90%", value: "Day 3" }] },
    {
      _tag: "Choice",
      id: "when",
      prompt: "When should it come back?",
      choices: [
        { value: "soon", label: "At the ring" },
        { value: "late", label: "After day 10" }
      ]
    }
  ]
}

const beat: logic.Beat = {
  id: "beat-1",
  says: ["One two ", { text: "three", signal: { link: "link1" } }, " four."],
  scene: argument,
  cues: [
    { _tag: "Mark", word: 4, part: "p2", signal: null },
    { _tag: "Mark", word: 3, part: "p1", signal: { link: "link1" } },
    { _tag: "Show", word: 2, part: "mine" }
  ],
  ask: { _tag: "Words", says: ["Which one?"] }
}

/* ---- a page that says what it was last told ---- */

const Said = UiSchema.TaggedEnum({ Said: { what: Schema.String } })
type Said = typeof Said.Type
const say = (what: string): Said => Said.Said({ what })

const page = { name: "Page", model: Schema.String, message: Said }

const onWeb = (draw: (h: Html.H<Said>) => View.Content<Said, never>) =>
  HtmlPlay.make(
    Html.component(page).make({
      init: () => "nothing yet",
      update: (_, { what }) => what,
      view: (h, said) => h.div.children(draw(h), h.p.children(`Said: ${said}`))
    }),
    {}
  )

const onPhone = (draw: (h: Native.Tags<Said>) => Native.NoTextInput<Said, Router.Router>) =>
  Play.make(
    Native.component(page).make({
      init: () => "nothing yet",
      update: (_, { what }) => what,
      view: (h, said) => h.view.children(draw(h), h.text.children(`Said: ${said}`))
    }),
    {}
  )

const said = (what: string) => Locator.text(`Said: ${what}`)
const button = (name: string) => HtmlLocator.role("button", { name })
/** On iOS a name is a prop, which no locator for attributes sees. */
const iosNamed = (name: string) =>
  Locator.make(`view named ${name}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
const touch = { x: 0, y: 0 }

const inBrowser = Effect.provide(TestHost.layer())
const PageRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") })
const onDevice = Effect.provide(
  Layer.merge(Router.memory({ routes: PageRoute, url: "/" }), TestDevice.layer("ios")).pipe(
    Layer.provideMerge(TestHost.layer())
  )
)

const mapOptions = (o: Partial<logic.ArgumentMapOptions<Said>> = {}): logic.ArgumentMapOptions<Said> => ({
  key: "map",
  scene: argument,
  state: "answering",
  onPress: (part) => say(`pressed ${part}`),
  menu: { open: null, onToggle: (part) => say(`menu ${part}`), onPick: (part, action) => say(`${action} ${part}`) },
  ...o
})

const shellOptions = (
  state: logic.SessionState<Said>,
  o: Partial<logic.SessionShellOptions<Said>> = {}
): logic.SessionShellOptions<Said> => ({
  layout: "desktop",
  state,
  agent: "claude_code",
  bar: {
    title: "Meno's paradox",
    steer: { key: "steer", open: false, onEmit: ({ _tag }) => say(_tag) },
    onEnd: say("ended")
  },
  label: argument.label,
  beat,
  steps: { count: 5, current: 1, onStep: (index) => say(`step ${index}`) },
  answer: {
    key: "answer",
    label: "Your answer",
    placeholder: "Type your answer",
    value: "The first",
    onUpdate: say,
    onSubmit: say("sent")
  },
  keys: [{ key: " ", label: "Pause" }],
  ...o
})

const everyState: ReadonlyArray<logic.SessionState<Said>> = [
  { _tag: "Starting" },
  { _tag: "Playing" },
  { _tag: "AwaitingAnswer" },
  { _tag: "AwaitingTutor", wait: "lost", action: { does: "retry", onPress: say("retried") } },
  { _tag: "Replaying", onReturn: say("returned") },
  { _tag: "Paused", onResume: say("resumed") },
  { _tag: "Ended" },
  {
    _tag: "LeasedElsewhere",
    holder: { agent: "cursor", where: "other-agent" },
    onWatch: say("watched"),
    onTakeOver: say("took over")
  },
  { _tag: "Offline" }
]

describe("the session's components", () => {
  it("have the same names on the web and on iOS", () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort())
    expect(Object.keys(web)).toHaveLength(18)
  })
})

describe("a beat", () => {
  const decode = Schema.decodeUnknownOption(logic.Beat)
  const json = (scene: unknown) => ({ id: "b", says: ["Look."], scene, cues: [] })

  it.effect("goes to JSON and back, with every kind of scene", () =>
    Effect.gen(function* () {
      const timeline: logic.TimelineScene = {
        _tag: "Timeline",
        label: "Two days",
        axis: "vertical",
        points: [
          { id: "a", text: "Then", madeBy: "source", when: { words: "80a" } },
          { id: "b", text: "Now", madeBy: "tutor", when: { at: DateTime.toUtc(now), form: "day" } }
        ]
      }
      const diagram: logic.DiagramModel = {
        _tag: "Diagram",
        label: "Opinion",
        nodes: [{ id: "a", text: "Opinion", madeBy: "source" }],
        edges: [],
        outline: [{ text: "Opinion", depth: 0 }],
        signals: { a: { link: "link1" } }
      }
      const passage: logic.PassageScene = { _tag: "Passage", label: "The paradox", ref: "Meno 80d" }
      for (const scene of [argument, timeline, code, diagram, artifact, passage]) {
        const sent = JSON.parse(JSON.stringify(yield* Schema.encodeEffect(logic.Beat)({ ...beat, scene })))
        expect(yield* Schema.decodeUnknownEffect(logic.Beat)(sent)).toEqual({ ...beat, scene })
      }
    })
  )

  it("refuses HTML, unknown signals and cues before the first word", () => {
    const passage = { _tag: "Passage", label: "The paradox", ref: "Meno 80d" }
    const html = { _tag: "ArtifactBlocks", label: "Mine", blocks: [{ _tag: "Html", id: "x", html: "<b>Hi</b>" }] }
    expect(Option.isSome(decode(json(passage)))).toBe(true)
    expect(Option.isNone(decode(json(html)))).toBe(true)
    expect(Option.isNone(decode({ ...json(passage), says: [{ text: "this", signal: { state: "red" } }] }))).toBe(true)
    expect(Option.isNone(decode({ ...json(passage), cues: [{ _tag: "Show", word: -1, part: "x" }] }))).toBe(true)
  })

  it("changes the scene as its words come out, in the order of the words", () => {
    const at = (revealed?: number) => {
      const scene = logic.sceneAt(beat, revealed)
      if (scene._tag !== "ArgumentMap") throw new Error("another scene")
      const [p1, p2] = scene.premises
      return { p1: p1?.signal, p2: p2?.signal, added: scene.additions?.length }
    }
    expect(at(0)).toEqual({ p1: undefined, p2: { link: "link1" }, added: 0 })
    expect(at(2)).toEqual({ p1: undefined, p2: { link: "link1" }, added: 1 })
    expect(at(3)).toEqual({ p1: { link: "link1" }, p2: { link: "link1" }, added: 1 })
    expect(at()).toEqual({ p1: { link: "link1" }, p2: undefined, added: 1 })
  })

  it("hides an edge with the part it leads to, and marks lines and edges by name", () => {
    const diagram: logic.DiagramModel = {
      _tag: "Diagram",
      label: "Opinion",
      nodes: ["a", "b", "c"].map((id) => ({ id, text: id, madeBy: "source" })),
      edges: [
        { from: "a", to: "b" },
        { from: "b", to: "c" }
      ],
      outline: [],
      signals: {}
    }
    const signal = { link: "link1" } as const
    const cues: logic.Beat["cues"] = [
      { _tag: "Show", word: 5, part: "c" },
      { _tag: "Mark", word: 1, part: logic.edgeId({ from: "a", to: "b" }), signal }
    ]
    expect(logic.sceneAt({ scene: diagram, cues }, 1)).toMatchObject({
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [{ from: "a", to: "b" }],
      signals: { "a>b": signal }
    })
    expect(logic.sceneAt({ scene: code, cues: [{ _tag: "Mark", word: 0, part: "13", signal }] }, 0)).toMatchObject({
      lines: [{}, { signal }, {}]
    })
  })

  it("asks only once everything before the question is out", () => {
    const voices = (revealed?: number) =>
      logic.beatCaptions(beat, revealed === undefined ? {} : { revealed }).map(({ voice }) => voice)
    expect([voices(3), voices(4), voices()]).toEqual([["said"], ["said", "ask"], ["said", "ask"]])
    expect(logic.beatCaptions(beat, { earlier: true }).map(({ voice }) => voice)).toEqual(["earlier", "earlier"])
  })
})

describe("the stage", () => {
  const view = (state: logic.StageState, selectedId?: string) => {
    const map = logic.argumentMap(mapOptions({ state, selectedId }))
    if (map.layout !== "converging") throw new Error("another layout")
    return map
  }

  it("steps back what isn't pointed at, and only while something is", () => {
    const dimmed = (state: logic.StageState) => view(state).premises.map(({ part }) => part.node.dimmed)
    expect(dimmed("focusing")).toEqual([true, false, true])
    expect(dimmed("answering")).toEqual([false, false, false])
    const { additions: _, ...plain } = argument
    const unmarked = { ...plain, premises: plain.premises.slice(0, 1) }
    const map = logic.argumentMap(mapOptions({ scene: unmarked, state: "focusing" }))
    expect(map.layout === "converging" && map.premises[0]?.part.node.dimmed).toBe(false)
  })

  it("can be pressed only while it waits for an answer, and a second press takes it back", () => {
    const press = (state: logic.StageState, selectedId?: string) =>
      view(state, selectedId).premises[0]?.part.node.onPress
    expect(press("answering")).toEqual(say("pressed p1"))
    expect(press("answering", "p1")).toEqual(say("pressed null"))
    for (const state of ["resting", "focusing", "replaying", "held"] as const) expect(press(state)).toBeUndefined()
  })

  it("draws the learner's part as theirs and nothing else, since a link would fill it", () => {
    expect(view("focusing").premises[0]?.under[0]?.node.signal).toEqual({ state: "own" })
  })

  it("gives no menu to the source, and none while an earlier beat shows", () => {
    const made = (state: logic.StageState) => {
      const { premises } = view(state)
      return [premises[0]?.part, premises[2]?.part, premises[0]?.under[0]].map((part) => part?.menu?.made)
    }
    expect(made("answering")).toEqual([undefined, "tutor", "learner"])
    expect(made("replaying")).toEqual([undefined, undefined, undefined])
  })

  it("says what it is and what it's for", () => {
    expect(logic.stageWords({ label: "The map", state: "replaying" })).toEqual({ label: "The map, at an earlier step" })
    expect(logic.stageWords({ label: "The map", state: "answering" }).hint).toBe("Press a part of it to answer")
  })
})

describe("ArgumentMap", () => {
  it("makes its own edges for a chain, with words for each", () => {
    const map = logic.argumentMap(mapOptions({ scene: { ...argument, layout: "chain" } }))
    expect(map.layout === "linked" && map.graph.edges.map(({ from, to }) => [from, to])).toEqual([
      ["p1", "p2"],
      ["p2", "p3"],
      ["p3", "end"]
    ])
    expect(map.layout === "linked" && map.graph.edges[0]?.words).toBe(
      "“You either know it or you do not” leads to “If you know it, you need not inquire”"
    )
  })

  it.effect("takes a premise as an answer on the web", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => web.ArgumentMap(h, mapOptions({ selectedId: "p2" })))
      yield* play.expect(button("If you know it, you need not inquire.")).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.click(button("You either know it or you do not."))
      yield* play.expect(said("pressed p1")).toExist()
      yield* play.expect(button("Actions for this reading")).toExist()
      yield* play.expect(button("Actions for So inquiry is impossible.")).toBeAbsent()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("takes a premise as an answer on iOS", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => native.ArgumentMap(h, mapOptions()))
      yield* play.fire(iosNamed("You either know it or you do not."), "press", touch)
      yield* play.expect(said("pressed p1")).toExist()
      yield* play.expect(iosNamed("Actions for this reading")).toExist()
      yield* play.expect(iosNamed("Actions for So inquiry is impossible.")).toBeAbsent()
    }).pipe(Effect.scoped, onDevice)
  )
})

describe("Timeline", () => {
  const scene: logic.TimelineScene = {
    _tag: "Timeline",
    label: "The dialogue",
    axis: "horizontal",
    points: ["a", "b", "c", "d"].map((id) => ({ id, text: id, madeBy: "source", when: { words: id } }))
  }
  const drawn = (range?: { from: string; to: string; text: string }) =>
    logic.timeline({ key: "t", now, scene: range === undefined ? scene : { ...scene, range }, state: "focusing" })

  it("highlights a stretch up to its last point, and steps back what's outside it", () => {
    const { points, range } = drawn({ from: "b", to: "c", text: "He gives up." })
    expect(range).toBe("He gives up.")
    expect(points.map(({ inRange }) => inRange)).toEqual([false, true, false, false])
    expect(points.map(({ dimmed }) => dimmed)).toEqual([true, false, false, true])
  })

  it("leaves out a stretch that ends before it starts, or at a point that isn't there", () => {
    expect(drawn({ from: "c", to: "b", text: "Back" }).range).toBeUndefined()
    expect(drawn({ from: "a", to: "x", text: "Away" }).range).toBeUndefined()
  })
})

describe("CodeWalk", () => {
  const text = logic.codeText(code)
  const edit = (value: string): Extract<logic.CodeWalkOptions<Said>, { mode: "edit" }> => ({
    key: "code",
    mode: "edit",
    scene: code,
    value,
    onUpdate: say,
    onReset: say("reset"),
    onSubmit: say("submitted")
  })

  it("has nothing to send or undo until the code changed", () => {
    expect(logic.codeEditor(edit(text))).toMatchObject({
      send: { disabled: true, emphasis: "plain" },
      reset: undefined
    })
    expect(logic.codeEditor(edit("new"))).toMatchObject({
      send: { emphasis: "primary" },
      reset: { label: "Start over" }
    })
    expect(logic.codeEditor({ ...edit("new"), sending: true })).toMatchObject({
      field: { disabled: true },
      send: { label: "Sending", disabled: true }
    })
  })

  it("marks only the lines the learner changed, added or removed", () => {
    const own = (value: string) =>
      logic
        .withEdits(code, value)
        .lines.flatMap(({ signal, tokens }) => (signal === undefined ? [] : [tokens[0]?.text]))
    expect(own(text)).toEqual([])
    expect(own(text.replace("* 2", "* 3"))).toEqual(["  return strength * 3"])
    expect(own(text.replace("\n}", "\n  // done\n}"))).toEqual(["  // done"])
    expect(own(text.replace("  return strength * 2\n", ""))).toEqual([])
    expect(logic.codeText(logic.withEdits(code, "x\ny"))).toBe("x\ny")
  })

  it.effect("takes a line as an answer, and edits on the web", () =>
    Effect.gen(function* () {
      const read = yield* onWeb((h) =>
        web.CodeWalk(h, {
          key: "code",
          mode: "read",
          scene: code,
          state: "answering",
          onPress: (l) => say(`line ${l}`)
        })
      )
      yield* read.click(button("Line 13, return strength * 2"))
      yield* read.expect(said("line 13")).toExist()
      yield* read.expect(Locator.text("This doubles the wait.")).toExist()

      const editor = yield* onWeb((h) => web.CodeWalk(h, edit("changed")))
      yield* editor.click(button("Start over"))
      yield* editor.expect(said("reset")).toExist()
      yield* editor.type(HtmlLocator.label("Your code"), "typed")
      yield* editor.expect(said("typed")).toExist()
      yield* editor.click(button("Send"))
      yield* editor.expect(said("submitted")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("takes a line as an answer, and edits on iOS", () =>
    Effect.gen(function* () {
      const read = yield* onPhone((h) =>
        native.CodeWalk(h, {
          key: "code",
          mode: "read",
          scene: code,
          state: "answering",
          onPress: (l) => say(`line ${l}`)
        })
      )
      yield* read.fire(iosNamed("Line 13, return strength * 2"), "press", touch)
      yield* read.expect(said("line 13")).toExist()

      const editor = yield* onPhone((h) => native.CodeWalk(h, edit("changed")))
      yield* editor.fire(iosNamed("Send"), "press", touch)
      yield* editor.expect(said("submitted")).toExist()
    }).pipe(Effect.scoped, onDevice)
  )
})

describe("DiagramScene", () => {
  const diagram: logic.DiagramModel = {
    _tag: "Diagram",
    label: "Opinion and knowledge",
    nodes: ["Opinion", "Knowledge"].map((text) => ({ id: text, text, madeBy: "source" })),
    edges: [{ from: "Opinion", to: "Knowledge" }],
    outline: [
      { text: "One", depth: 0 },
      { text: "Under one", depth: 2 },
      { text: "Two", depth: 0 }
    ],
    signals: {}
  }
  const options = (state: logic.DiagramState): logic.DiagramSceneOptions<Said> => ({
    key: "diagram",
    label: diagram.label,
    diagram: state,
    outlineOpen: false,
    onToggleOutline: (open) => say(`outline ${open}`)
  })

  it("puts the outline's lines under each other, and writes one when there is none", () => {
    expect(logic.diagramOutline(diagram)).toEqual([
      { text: "One", under: [{ text: "Under one", under: [] }] },
      { text: "Two", under: [] }
    ])
    expect(logic.diagramOutline({ ...diagram, outline: [] })).toEqual([
      { text: "Opinion", under: [{ text: "Leads to Knowledge", under: [] }] },
      { text: "Knowledge", under: [] }
    ])
  })

  it.effect("says it in words when the drawing fails, and lets the web bring its own board", () =>
    Effect.gen(function* () {
      const failed = yield* onWeb((h) => web.DiagramScene(h, options({ _tag: "CheckFailed", diagram })))
      yield* failed.expect(Locator.text(logic.DIAGRAM_FAILED)).toExist()
      yield* failed.expect(Locator.text("Under one")).toExist()

      const board = yield* onWeb((h) =>
        web.DiagramScene(h, {
          ...options({ _tag: "Ready", diagram }),
          renderBoard: ({ label }) => h.p.children(`Board of ${label}`)
        })
      )
      yield* board.expect(Locator.text("Board of Opinion and knowledge")).toExist()
      yield* board.expect(Locator.className("p-node")).toBeAbsent()
      yield* board.click(button("In words"))
      yield* board.expect(said("outline true")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )
})

describe("ArtifactScene", () => {
  const options = (state: logic.ArtifactState<Said>, answers = {}): logic.ArtifactSceneOptions<Said> => ({
    key: "artifact",
    label: artifact.label,
    size: "full",
    artifact: state,
    answers,
    onAnswer: (block, value) => say(`${block} ${value}`)
  })
  const words = ["day by day", "They run away", "strength * 2", "A longer wait", "Day 3", "When should it come back?"]

  it.effect("draws every block with our own parts on the web, and takes an answer", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => web.ArtifactScene(h, options({ _tag: "Ready", artifact })))
      for (const part of words) expect(play.root.text()).toContain(part)
      for (const part of ["p-mark", "p-code", "p-plot", "p-bars", "p-node", "p-facts"]) {
        yield* play.expect(Locator.className(part)).toExist()
      }
      yield* play.expect(Locator.tag("iframe")).toBeAbsent()
      yield* play.click(HtmlLocator.role("radio", { name: "At the ring" }))
      yield* play.expect(said("when soon")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("keeps an answer that was sent, and offers another try when it failed", () =>
    Effect.gen(function* () {
      const answered = yield* onWeb((h) =>
        web.ArtifactScene(h, options({ _tag: "Answered", artifact }, { when: "soon" }))
      )
      yield* answered.expect(HtmlLocator.role("radio", { name: "At the ring" })).toBeAbsent()
      yield* answered.expect(Locator.text("Your answer: At the ring")).toExist()
      const failed = yield* onWeb((h) => web.ArtifactScene(h, options({ _tag: "Failed", onRetry: say("again") })))
      yield* failed.click(button("Try again"))
      yield* failed.expect(said("again")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("draws two charts and two graphs in one artifact on iOS", () =>
    Effect.gen(function* () {
      const twice = artifact.blocks.flatMap((block) =>
        block._tag === "LinePlot" || block._tag === "Graph" ? [block, { ...block, id: `${block.id}-2` }] : []
      )
      const ready = options({ _tag: "Ready", artifact: { ...artifact, blocks: twice } })
      const play = yield* onPhone((h) => native.ArtifactScene(h, ready))
      expect(play.root.text().split("A longer wait")).toHaveLength(3)
    }).pipe(Effect.scoped, onDevice)
  )

  it.effect("draws every block on iOS, and takes an answer", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => native.ArtifactScene(h, options({ _tag: "Ready", artifact })))
      for (const part of words) expect(play.root.text()).toContain(part)
      yield* play.fire(iosNamed("At the ring"), "press", touch)
      yield* play.expect(said("when soon")).toExist()
    }).pipe(Effect.scoped, onDevice)
  )
})

describe("ChoiceAnswer", () => {
  const options = (
    state: logic.ChoiceAnswerState,
    form: "onStage" | "list" = "onStage"
  ): logic.ChoiceAnswerOptions<Said> => ({
    key: "choice",
    label: "How did he know?",
    form,
    state,
    choices: [
      { value: "taught", label: "He was taught" },
      { value: "recalled", label: "He recalled it" }
    ],
    onPick: (value) => say(`picked ${value}`),
    onSubmit: say("sent")
  })
  const picked = { _tag: "Picked", value: "recalled" } as const
  const submitted = { _tag: "Submitted", value: "recalled" } as const

  it("rings the pick, then draws it as the learner's own once it's sent", () => {
    expect(logic.choiceNodes(options(picked)).map(({ selected, signal }) => [selected, signal])).toEqual([
      [false, undefined],
      [true, undefined]
    ])
    expect(logic.choiceNodes(options(submitted))).toEqual([
      { value: "taught", label: "He was taught", dimmed: true },
      { value: "recalled", label: "He recalled it", signal: { state: "own" } }
    ])
    expect([{ _tag: "Idle" } as const, picked, submitted].map((s) => logic.choiceButton(options(s))?.emphasis)).toEqual(
      [undefined, "primary", undefined]
    )
  })

  it.effect("picks and sends on the web, in either form", () =>
    Effect.gen(function* () {
      const nodes = yield* onWeb((h) => web.ChoiceAnswer(h, options(picked)))
      yield* nodes.expect(button("He recalled it")).toHaveAttributes({ "aria-pressed": "true" })
      yield* nodes.click(button("He was taught"))
      yield* nodes.expect(said("picked taught")).toExist()
      const list = yield* onWeb((h) => web.ChoiceAnswer(h, options(picked, "list")))
      yield* list
        .expect(HtmlLocator.role("radio", { name: "He recalled it" }))
        .toHaveAttributes({ "aria-checked": "true" })
      yield* list.click(button("Send"))
      yield* list.expect(said("sent")).toExist()
      const sent = yield* onWeb((h) => web.ChoiceAnswer(h, options(submitted, "list")))
      yield* sent.expect(button("Send")).toBeAbsent()
      yield* sent.expect(Locator.text("Your answer: He recalled it")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("picks and sends on iOS", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => native.ChoiceAnswer(h, options(picked)))
      yield* play.fire(iosNamed("He was taught"), "press", touch)
      yield* play.expect(said("picked taught")).toExist()
      yield* play.fire(iosNamed("Send"), "press", touch)
      yield* play.expect(said("sent")).toExist()
    }).pipe(Effect.scoped, onDevice)
  )
})

describe("ConfidencePicker", () => {
  it("can be skipped only until it's answered", () => {
    const skip = (state: logic.ConfidenceState) =>
      logic.skipButton({ key: "sure", state, onPick: say, onSkip: say("skipped") })?.label
    expect(skip({ _tag: "Asking" })).toBe("Skip")
    expect(skip({ _tag: "Picked", confidence: "high" })).toBeUndefined()
  })
})

describe("LevelChange", () => {
  const refused: logic.LevelNews = {
    skill: "Recollection",
    change: "refused",
    from: Level.make(2),
    missing: { to: Level.make(3), requirements: [{ words: "A correct answer on another day", met: false }] }
  }
  const raised: logic.LevelNews = { skill: "Recollection", change: "raised", from: Level.make(2), to: Level.make(3) }
  const options = (news: logic.LevelNews | null): logic.LevelChangeOptions<Said> => ({
    key: "level",
    news,
    state: "shown",
    menu: { open: false, onToggle: (open) => say(`menu ${open}`), onPick: say }
  })

  it("marks only a raise, and shows the level that stays when it's refused", () => {
    const marks = (news: logic.LevelNews) =>
      logic.levelSentence(news).flatMap((p) => (typeof p === "string" ? [] : [p.signal]))
    expect(marks(raised)).toEqual([{ state: "agree" }])
    expect(marks({ ...raised, change: "lowered", to: Level.make(1) })).toEqual([])
    expect(marks(refused)).toEqual([])
    expect(logic.newsMeter(refused, "shown")).toMatchObject({ level: 2, target: 3 })
    expect(logic.levelAnnouncement(refused)).toBe(
      "Recollection isn't at level 3 yet. One thing is missing for level 3."
    )
  })

  it.effect("has its region before the news, then says it on the web", () =>
    Effect.gen(function* () {
      const quiet = yield* onWeb((h) => web.LevelChange(h, options(null)))
      yield* quiet.expect(Locator.attr("aria-live", "polite")).toExist()
      const play = yield* onWeb((h) => web.LevelChange(h, options(refused)))
      yield* play.expect(Locator.text("A correct answer on another day")).toExist()
      yield* play.click(button("Actions for the level of Recollection"))
      yield* play.expect(said("menu true")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("says it on iOS", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => native.LevelChange(h, options(raised)))
      expect(play.root.text()).toContain("Recollection went up to level 3.")
      yield* play.fire(iosNamed("Actions for the level of Recollection"), "press", touch)
      yield* play.expect(said("menu true")).toExist()
    }).pipe(Effect.scoped, onDevice)
  )
})

describe("SessionSummary", () => {
  const summary: logic.SessionSummaryContent = {
    covered: ["Aporia", "Recollection", "Elenchus"],
    struggled: ["Elenchus"],
    next: "You start with the boy and the square.",
    levels: [
      { skill: "Aporia", from: Level.make(1), to: Level.make(2) },
      { skill: "Elenchus", from: Level.make(3), to: Level.make(2) }
    ],
    reviews: [{ skill: "Aporia", at: DateTime.add(now, { days: 1 }) }],
    checks: 6,
    minutes: 1
  }
  const empty: logic.SessionSummaryContent = {
    covered: [],
    struggled: [],
    levels: [],
    reviews: [],
    checks: 0,
    minutes: 3
  }
  const shared = { key: "summary", made: { by: "claude_code", at: now, now } } as const

  it("says what it came to in sentences", () => {
    expect(logic.summarySentence(summary)).toBe("You worked on Aporia, Recollection and Elenchus.")
    expect(logic.levelsSentence(summary)).toBe("1 level went up and 1 level went down.")
    expect(logic.levelsSentence(empty)).toBeUndefined()
    expect(logic.summaryFacts(summary)).toContainEqual({ label: "Time", value: "1 minute" })
  })

  it.effect("ends the session with Done on the web, and a row has none", () =>
    Effect.gen(function* () {
      const full = yield* onWeb((h) => web.SessionSummary(h, { ...shared, size: "full", summary, onDone: say("done") }))
      for (const title of Object.values(logic.summaryTitles)) yield* full.expect(Locator.text(title)).toExist()
      yield* full.click(button("Done"))
      yield* full.expect(said("done")).toExist()
      const early = yield* onWeb((h) =>
        web.SessionSummary(h, { ...shared, size: "full", summary: empty, onDone: say("done") })
      )
      for (const title of Object.values(logic.summaryTitles)) yield* early.expect(Locator.text(title)).toBeAbsent()
      const short = yield* onWeb((h) =>
        web.SessionSummary(h, { ...shared, size: "short", summary, href: "/sessions/1" })
      )
      yield* short.expect(button("Done")).toBeAbsent()
      yield* short.expect(HtmlLocator.role("link", { name: "See summary" })).toHaveAttributes({ href: "/sessions/1" })
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("ends the session with Done on iOS", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) =>
        native.SessionSummary(h, { ...shared, size: "full", summary, onDone: say("done") })
      )
      expect(play.root.text()).toContain("You start with the boy and the square.")
      yield* play.fire(iosNamed("Done"), "press", touch)
      yield* play.expect(said("done")).toExist()
    }).pipe(Effect.scoped, onDevice)
  )
})

describe("FinalCheck", () => {
  it("offers the check, and marks the word once the course is mastered", () => {
    const course = "Plato's Meno"
    expect(logic.startButton({ course, stage: "offered", questions: 8, onStart: say("start") })?.emphasis).toBe(
      "primary"
    )
    expect(logic.startButton({ course, stage: "mastered" })).toBeUndefined()
    expect(logic.finalWords({ course, stage: "mastered" }).title).toContainEqual({
      text: "mastered",
      signal: { state: "agree" }
    })
  })
})

describe("the session's controls", () => {
  it("steers with the three ways, as something that happened", () => {
    const menu = logic.steerMenu({ key: "steer", open: true, onEmit: (event) => event })
    expect(menu.items.map(({ label }) => label)).toEqual(["Harder", "Easier", "Just tell me"])
    expect(menu.onPick("tell")).toEqual(logic.SteerEvent.PickedSteer({ steer: "tell" }))
    expect(menu.onToggle(false)).toEqual(logic.SteerEvent.ToggledSteer({ open: false }))
  })

  it("ends and links with the same words everywhere", () => {
    expect(logic.endButton(say("end"))).toMatchObject({ label: "End session", emphasis: "bare" })
    expect(logic.fullscreenLink("/s/1")).toEqual({ label: "Open fullscreen", href: "/s/1" })
  })

  it("counts beats as people do", () => {
    expect(logic.replayBanner({ current: 1, count: 5, onReturn: say("now") })).toMatchObject({
      text: "Viewing beat 2 of 5",
      action: { label: "Return to now", emphasis: "bare" }
    })
  })

  it("names who is thinking, and offers a way on only once it's lost", () => {
    const action = { does: "reopen", onPress: say("open") } as const
    const words = (wait: logic.TutorWait | null) => logic.waitingWords({ agent: "other", wait })
    expect(words(null)).toBe("")
    expect(words("waiting")).toBe("Your agent is thinking")
    expect(words("lost")).toBe("Lost the connection to your agent. Your answer is saved.")
    expect(logic.waitingButton({ agent: "other", wait: "slow", action })).toBeUndefined()
    expect(logic.waitingButton({ agent: "other", wait: "lost", action })?.label).toBe("Reopen the session")
  })

  it("says who has the session, and what taking it does", () => {
    const button = (where: logic.LeaseHolder["where"]) =>
      logic.leaseButtons({ holder: { agent: "cursor", where }, onWatch: say("w"), onTakeOver: say("t") }).takeOver.label
    expect([button("other-agent"), button("other-device")]).toEqual(["Take over", "Continue here"])
    expect(logic.leaseWords({ agent: "cursor", where: "other-agent" }).title).toBe("Cursor is teaching this session")
  })

  it("draws a cap for each key", () => {
    expect(logic.keyCaps({ key: "ArrowLeft", label: "Back" })).toEqual(["←"])
    expect(logic.keyCaps({ key: "z", mod: true, label: "Undo" }, true)).toEqual(["⌘", "Z"])
    expect(logic.keyCaps({ key: " ", mod: true, label: "Pause" })).toEqual(["Ctrl", "Space"])
  })
})

describe("SessionShell", () => {
  const parts = (state: logic.SessionState<Said>, o?: Partial<logic.SessionShellOptions<Said>>) => {
    const {
      announcement: _,
      answer,
      band,
      bar,
      captions,
      dots,
      keys,
      replay,
      stage,
      waiting
    } = logic.sessionView(shellOptions(state, o))
    return [
      stage !== undefined && `stage ${stage.state}`,
      captions.length > 0 && "captions",
      waiting.wait !== null && "waiting",
      dots !== undefined && "dots",
      answer !== undefined && "answer",
      keys.length > 0 && "keys",
      band !== undefined && "band",
      replay !== undefined && "replay",
      bar.steer !== undefined && "steer",
      bar.onEnd !== undefined && "end"
    ].filter((part) => part !== false)
  }

  it("shows what each state needs, and nothing else", () => {
    expect(Object.fromEntries(everyState.map((state) => [state._tag, parts(state).join(", ")]))).toEqual({
      Starting: "stage resting, end",
      Playing: "stage focusing, captions, dots, answer, keys, steer, end",
      AwaitingAnswer: "stage answering, captions, dots, answer, keys, steer, end",
      AwaitingTutor: "stage resting, waiting, dots, answer, keys, steer, end",
      Replaying: "stage replaying, captions, dots, keys, replay, end",
      Paused: "stage focusing, captions, dots, answer, keys, band, steer, end",
      Ended: "",
      LeasedElsewhere: "stage held, captions, end",
      Offline: "stage resting, captions, dots, answer, keys, band, steer, end"
    })
  })

  it("leaves typing out when the question has choices, and keys out where there's no keyboard", () => {
    const choice: logic.Beat = {
      ...beat,
      ask: { _tag: "Choice", says: ["Which?"], choices: [{ value: "a", label: "A" }] }
    }
    expect(parts({ _tag: "AwaitingAnswer" }, { beat: choice })).not.toContain("answer")
    expect(parts({ _tag: "AwaitingAnswer" }, { layout: "phone" })).not.toContain("keys")
  })

  it("links to the whole page from a chat, where it can't be ended", () => {
    const { bar, stage } = logic.sessionView(
      shellOptions(
        { _tag: "Playing" },
        { layout: "inline", bar: { title: "Meno", onEnd: say("end"), fullscreenHref: "/s/1" } }
      )
    )
    expect([bar.fullscreenHref, bar.onEnd, stage?.size]).toEqual(["/s/1", undefined, "compact"])
  })

  it("reads a beat out once, whole, while its words come out", () => {
    const spoken = (state: logic.SessionState<Said>, revealed?: number) =>
      logic.sessionView(shellOptions(state, { revealed })).announcement
    const whole = "One two three four. Which one?"
    expect([
      spoken({ _tag: "Playing" }, 1),
      spoken({ _tag: "Playing" }, 3),
      spoken({ _tag: "AwaitingAnswer" })
    ]).toEqual([whole, whole, whole])
    expect(spoken({ _tag: "AwaitingTutor", wait: "waiting" })).toBe("")
  })

  const scene = "The scene"
  const summary = "The summary"

  it.effect("draws every state on the web, with one region that's always there", () =>
    Effect.forEach(
      everyState,
      (state) =>
        Effect.gen(function* () {
          const play = yield* onWeb((h) =>
            web.SessionShell(h, shellOptions(state), { scene: h.p.children(scene), summary: h.p.children(summary) })
          )
          const text = play.root.text()
          expect([text.includes(scene), text.includes(summary)]).toEqual([
            state._tag !== "Starting" && state._tag !== "Ended",
            state._tag === "Ended"
          ])
          yield* play.expect(Locator.attr("aria-live", "polite")).toExist()
        }).pipe(Effect.scoped, inBrowser),
      { discard: true }
    )
  )

  it.effect("goes on from each state that stops it, on the web", () =>
    Effect.forEach(
      [
        ["Replaying", "Return to now", "returned"],
        ["Paused", "Resume", "resumed"],
        ["LeasedElsewhere", "Take over", "took over"],
        ["LeasedElsewhere", "Watch", "watched"],
        ["AwaitingTutor", "Try again", "retried"],
        ["AwaitingAnswer", "Send", "sent"],
        ["AwaitingAnswer", "End session", "ended"],
        ["AwaitingAnswer", "Step 1 of 5", "step 0"]
      ] as const,
      ([tag, label, what]) =>
        Effect.gen(function* () {
          const state = everyState.find(({ _tag }) => _tag === tag) ?? { _tag: "Starting" }
          const play = yield* onWeb((h) => web.SessionShell(h, shellOptions(state), { scene: h.p.children(scene) }))
          yield* play.click(button(label))
          yield* play.expect(said(what)).toExist()
        }).pipe(Effect.scoped, inBrowser),
      { discard: true }
    )
  )

  it.effect("draws every state on iOS, and sends an answer", () =>
    Effect.gen(function* () {
      for (const state of everyState) {
        const play = yield* onPhone((h) =>
          native.SessionShell(h, shellOptions(state, { layout: "phone" }), {
            scene: h.text.children(scene),
            summary: h.text.children(summary)
          })
        )
        expect(play.root.text().includes(summary)).toBe(state._tag === "Ended")
        if (state._tag !== "AwaitingAnswer") continue
        yield* play.fire(iosNamed("Send"), "press", touch)
        yield* play.expect(said("sent")).toExist()
      }
    }).pipe(Effect.scoped, onDevice)
  )
})
