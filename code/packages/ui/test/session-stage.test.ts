import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Option, Schema } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import * as logic from "../src/session-stage.logic.ts"
import * as native from "../src/session-stage.native.ts"
import * as web from "../src/session-stage.web.ts"
import { type Sent, button, itOnPhone, itOnWeb, named, onPhone, onWeb, send, touch } from "./support/hosts.ts"
import { argument, beat, choiceOptions, code, everyState, now, shellOptions } from "./support/lesson.ts"

/* ---- a lesson ---- */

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

const mapOptions = (o: Partial<logic.ArgumentMapOptions<Sent>> = {}): logic.ArgumentMapOptions<Sent> => ({
  key: "map",
  scene: argument,
  state: "answering",
  onPress: (part) => send(`pressed ${part}`),
  menu: { open: null, onToggle: (part) => send(`menu ${part}`), onPick: (part, action) => send(`${action} ${part}`) },
  ...o
})

describe("the session's components", () => {
  it("have the same names on the web and on iOS", () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort())
    expect(Object.keys(web)).toHaveLength(19)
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
    expect(press("answering")).toEqual(send("pressed p1"))
    expect(press("answering", "p1")).toEqual(send("pressed null"))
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

  itOnWeb("takes a premise as an answer on the web", function* () {
    const play = yield* onWeb((h) => web.ArgumentMap(h, mapOptions({ selectedId: "p2" })))
    yield* play.expect(button("If you know it, you need not inquire.")).toHaveAttributes({ "aria-pressed": "true" })
    yield* play.click(button("You either know it or you do not."))
    expect(play.root.model()?.at(-1)).toBe("pressed p1")
    yield* play.expect(button("Actions for this reading")).toExist()
    yield* play.expect(button("Actions for So inquiry is impossible.")).toBeAbsent()
  })

  itOnPhone("takes a premise as an answer on iOS", function* () {
    const play = yield* onPhone((h) => native.ArgumentMap(h, mapOptions()))
    yield* play.fire(named("You either know it or you do not."), "press", touch)
    expect(play.root.model()?.at(-1)).toBe("pressed p1")
    yield* play.expect(named("Actions for this reading")).toExist()
    yield* play.expect(named("Actions for So inquiry is impossible.")).toBeAbsent()
  })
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
  const edit = (value: string): Extract<logic.CodeWalkOptions<Sent>, { mode: "edit" }> => ({
    key: "code",
    mode: "edit",
    scene: code,
    value,
    onUpdate: send,
    onReset: send("reset"),
    onSubmit: send("submitted")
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

  itOnWeb("takes a line as an answer, and edits on the web", function* () {
    const read = yield* onWeb((h) =>
      web.CodeWalk(h, {
        key: "code",
        mode: "read",
        scene: code,
        state: "answering",
        onPress: (l) => send(`line ${l}`)
      })
    )
    yield* read.click(button("Line 13, return strength * 2"))
    expect(read.root.model()?.at(-1)).toBe("line 13")
    yield* read.expect(Locator.text("This doubles the wait.")).toExist()

    const editor = yield* onWeb((h) => web.CodeWalk(h, edit("changed")))
    yield* editor.click(button("Start over"))
    expect(editor.root.model()?.at(-1)).toBe("reset")
    yield* editor.type(HtmlLocator.label("Your code"), "typed")
    expect(editor.root.model()?.at(-1)).toBe("typed")
    yield* editor.click(button("Send"))
    expect(editor.root.model()?.at(-1)).toBe("submitted")
  })

  itOnPhone("takes a line as an answer, and edits on iOS", function* () {
    const read = yield* onPhone((h) =>
      native.CodeWalk(h, {
        key: "code",
        mode: "read",
        scene: code,
        state: "answering",
        onPress: (l) => send(`line ${l}`)
      })
    )
    yield* read.fire(named("Line 13, return strength * 2"), "press", touch)
    expect(read.root.model()?.at(-1)).toBe("line 13")

    const editor = yield* onPhone((h) => native.CodeWalk(h, edit("changed")))
    yield* editor.fire(named("Send"), "press", touch)
    expect(editor.root.model()?.at(-1)).toBe("submitted")
  })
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
  const options = (state: logic.DiagramState): logic.DiagramSceneOptions<Sent> => ({
    key: "diagram",
    label: diagram.label,
    diagram: state,
    outlineOpen: false,
    onToggleOutline: (open) => send(`outline ${open}`)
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

  itOnWeb("says it in words when the drawing fails, and lets the web bring its own board", function* () {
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
    expect(board.root.model()?.at(-1)).toBe("outline true")
  })
})

describe("ArtifactScene", () => {
  const options = (state: logic.ArtifactState<Sent>, answers = {}): logic.ArtifactSceneOptions<Sent> => ({
    key: "artifact",
    label: artifact.label,
    size: "full",
    artifact: state,
    answers,
    onAnswer: (block, value) => send(`${block} ${value}`)
  })
  const words = ["day by day", "They run away", "strength * 2", "A longer wait", "Day 3", "When should it come back?"]

  itOnWeb("draws every block with our own parts on the web, and takes an answer", function* () {
    const play = yield* onWeb((h) => web.ArtifactScene(h, options({ _tag: "Ready", artifact })))
    for (const part of words) expect(play.root.text()).toContain(part)
    for (const part of ["p-mark", "p-code", "p-plot", "p-bars", "p-node", "p-facts"]) {
      yield* play.expect(Locator.className(part)).toExist()
    }
    yield* play.expect(Locator.tag("iframe")).toBeAbsent()
    yield* play.click(HtmlLocator.role("radio", { name: "At the ring" }))
    expect(play.root.model()?.at(-1)).toBe("when soon")
  })

  itOnWeb("keeps an answer that was sent, and offers another try when it failed", function* () {
    const answered = yield* onWeb((h) =>
      web.ArtifactScene(h, options({ _tag: "Answered", artifact }, { when: "soon" }))
    )
    yield* answered.expect(HtmlLocator.role("radio", { name: "At the ring" })).toBeAbsent()
    yield* answered.expect(Locator.text("Your answer: At the ring")).toExist()
    const failed = yield* onWeb((h) => web.ArtifactScene(h, options({ _tag: "Failed", onRetry: send("again") })))
    yield* failed.click(button("Try again"))
    expect(failed.root.model()?.at(-1)).toBe("again")
  })

  itOnPhone("draws two charts and two graphs in one artifact on iOS", function* () {
    const twice = artifact.blocks.flatMap((block) =>
      block._tag === "LinePlot" || block._tag === "Graph" ? [block, { ...block, id: `${block.id}-2` }] : []
    )
    const ready = options({ _tag: "Ready", artifact: { ...artifact, blocks: twice } })
    const play = yield* onPhone((h) => native.ArtifactScene(h, ready))
    expect(play.root.text().split("A longer wait")).toHaveLength(3)
  })

  itOnPhone("draws every block on iOS, and takes an answer", function* () {
    const play = yield* onPhone((h) => native.ArtifactScene(h, options({ _tag: "Ready", artifact })))
    for (const part of words) expect(play.root.text()).toContain(part)
    yield* play.fire(named("At the ring"), "press", touch)
    expect(play.root.model()?.at(-1)).toBe("when soon")
  })
})

describe("ChoiceAnswer", () => {
  const picked = { _tag: "Picked", value: "recalled" } as const
  const submitted = { _tag: "Submitted", value: "recalled" } as const

  it("rings the pick, then draws it as the learner's own once it's sent", () => {
    expect(logic.choiceNodes(choiceOptions(picked)).map(({ selected, signal }) => [selected, signal])).toEqual([
      [false, undefined],
      [true, undefined]
    ])
    expect(logic.choiceNodes(choiceOptions(submitted))).toEqual([
      { value: "taught", label: "He was taught", dimmed: true },
      { value: "recalled", label: "He recalled it", signal: { state: "own" } }
    ])
    expect(
      [{ _tag: "Idle" } as const, picked, submitted].map((s) => logic.choiceButton(choiceOptions(s))?.emphasis)
    ).toEqual([undefined, "primary", undefined])
  })

  itOnWeb("picks and sends on the web, in either form", function* () {
    const nodes = yield* onWeb((h) => web.ChoiceAnswer(h, choiceOptions(picked)))
    yield* nodes.expect(button("He recalled it")).toHaveAttributes({ "aria-pressed": "true" })
    yield* nodes.click(button("He was taught"))
    expect(nodes.root.model()?.at(-1)).toBe("picked taught")
    const list = yield* onWeb((h) => web.ChoiceAnswer(h, choiceOptions(picked, "list")))
    yield* list
      .expect(HtmlLocator.role("radio", { name: "He recalled it" }))
      .toHaveAttributes({ "aria-checked": "true" })
    yield* list.click(button("Send"))
    expect(list.root.model()?.at(-1)).toBe("sent")
    const sent = yield* onWeb((h) => web.ChoiceAnswer(h, choiceOptions(submitted, "list")))
    yield* sent.expect(button("Send")).toBeAbsent()
    yield* sent.expect(Locator.text("Your answer: He recalled it")).toExist()
  })

  itOnPhone("picks and sends on iOS", function* () {
    const play = yield* onPhone((h) => native.ChoiceAnswer(h, choiceOptions(picked)))
    yield* play.fire(named("He was taught"), "press", touch)
    expect(play.root.model()?.at(-1)).toBe("picked taught")
    yield* play.fire(named("Send"), "press", touch)
    expect(play.root.model()?.at(-1)).toBe("sent")
  })
})

describe("ConfidencePicker", () => {
  it("can be skipped only until it's answered", () => {
    const skip = (state: logic.ConfidenceState) =>
      logic.skipButton({ key: "sure", state, onPick: send, onSkip: send("skipped") })?.label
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
  const options = (news: logic.LevelNews | null): logic.LevelChangeOptions<Sent> => ({
    key: "level",
    news,
    state: "shown",
    menu: { open: false, onToggle: (open) => send(`menu ${open}`), onPick: send }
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

  itOnWeb("has its region before the news, then says it on the web", function* () {
    const quiet = yield* onWeb((h) => web.LevelChange(h, options(null)))
    yield* quiet.expect(Locator.attr("aria-live", "polite")).toExist()
    const play = yield* onWeb((h) => web.LevelChange(h, options(refused)))
    yield* play.expect(Locator.text("A correct answer on another day")).toExist()
    yield* play.click(button("Actions for the level of Recollection"))
    expect(play.root.model()?.at(-1)).toBe("menu true")
  })

  itOnPhone("says it on iOS", function* () {
    const play = yield* onPhone((h) => native.LevelChange(h, options(raised)))
    expect(play.root.text()).toContain("Recollection went up to level 3.")
    yield* play.fire(named("Actions for the level of Recollection"), "press", touch)
    expect(play.root.model()?.at(-1)).toBe("menu true")
  })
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

  itOnWeb("ends the session with Done on the web, and a row has none", function* () {
    const full = yield* onWeb((h) => web.SessionSummary(h, { ...shared, size: "full", summary, onDone: send("done") }))
    for (const title of Object.values(logic.summaryTitles)) yield* full.expect(Locator.text(title)).toExist()
    yield* full.click(button("Done"))
    expect(full.root.model()?.at(-1)).toBe("done")
    const early = yield* onWeb((h) =>
      web.SessionSummary(h, { ...shared, size: "full", summary: empty, onDone: send("done") })
    )
    for (const title of Object.values(logic.summaryTitles)) yield* early.expect(Locator.text(title)).toBeAbsent()
    const short = yield* onWeb((h) => web.SessionSummary(h, { ...shared, size: "short", summary, href: "/sessions/1" }))
    yield* short.expect(button("Done")).toBeAbsent()
    yield* short.expect(HtmlLocator.role("link", { name: "See summary" })).toHaveAttributes({ href: "/sessions/1" })
  })

  itOnPhone("ends the session with Done on iOS", function* () {
    const play = yield* onPhone((h) =>
      native.SessionSummary(h, { ...shared, size: "full", summary, onDone: send("done") })
    )
    expect(play.root.text()).toContain("You start with the boy and the square.")
    yield* play.fire(named("Done"), "press", touch)
    expect(play.root.model()?.at(-1)).toBe("done")
  })
})

describe("FinalCheck", () => {
  it("offers the check, and marks the word once the course is mastered", () => {
    const course = "Plato's Meno"
    expect(logic.startButton({ course, stage: "offered", questions: 8, onStart: send("start") })?.emphasis).toBe(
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
    expect(logic.endButton(send("end"))).toMatchObject({ label: "End session", emphasis: "plain" })
    expect(logic.fullscreenLink("/s/1")).toEqual({ label: "Open fullscreen", href: "/s/1" })
  })

  it("counts beats as people do", () => {
    expect(logic.replayBanner({ current: 1, count: 5, onReturn: send("now") })).toMatchObject({
      text: "Viewing beat 2 of 5",
      action: { label: "Return to now", emphasis: "bare" }
    })
  })

  it("names who is thinking, and offers a way on only once it's lost", () => {
    const action = { does: "reopen", onPress: send("open") } as const
    const words = (wait: logic.TutorWait | null) => logic.waitingWords({ agent: "other", wait })
    expect(words(null)).toBe("")
    expect(words("waiting")).toBe("Your agent is thinking")
    expect(words("lost")).toBe("Lost the connection to your agent. Your answer is saved.")
    expect(logic.waitingButton({ agent: "other", wait: "slow", action })).toBeUndefined()
    expect(logic.waitingButton({ agent: "other", wait: "lost", action })?.label).toBe("Reopen the session")
  })

  it("says who has the session, and what taking it does", () => {
    const button = (where: logic.LeaseHolder["where"]) =>
      logic.leaseButtons({ holder: { agent: "cursor", where }, onWatch: send("w"), onTakeOver: send("t") }).takeOver
        .label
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
  const parts = (state: logic.SessionState<Sent>, o?: Partial<logic.SessionShellOptions<Sent>>) => {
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
        { layout: "inline", bar: { title: "Meno", onEnd: send("end"), fullscreenHref: "/s/1" } }
      )
    )
    expect([bar.fullscreenHref, bar.onEnd, stage?.size]).toEqual(["/s/1", undefined, "compact"])
  })

  it("reads a beat out once, whole, while its words come out", () => {
    const spoken = (state: logic.SessionState<Sent>, revealed?: number) =>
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

  itOnWeb("draws every state on the web, with one region that's always there", function* () {
    for (const state of everyState) {
      const play = yield* onWeb((h) =>
        web.SessionShell(h, shellOptions(state), { scene: h.p.children(scene), summary: h.p.children(summary) })
      )
      const text = play.root.text()
      expect([text.includes(scene), text.includes(summary)]).toEqual([
        state._tag !== "Starting" && state._tag !== "Ended",
        state._tag === "Ended"
      ])
      yield* play.expect(Locator.attr("aria-live", "polite")).toExist()
    }
  })

  itOnWeb("goes on from each state that stops it, on the web", function* () {
    const ways = [
      ["Replaying", "Return to now", "returned"],
      ["Paused", "Resume", "resumed"],
      ["LeasedElsewhere", "Take over", "took over"],
      ["LeasedElsewhere", "Watch", "watched"],
      ["AwaitingTutor", "Try again", "retried"],
      ["AwaitingAnswer", "Send", "sent"],
      ["AwaitingAnswer", "End session", "ended"],
      ["AwaitingAnswer", "Step 1 of 5", "step 0"]
    ] as const
    for (const [tag, label, what] of ways) {
      const state = everyState.find(({ _tag }) => _tag === tag) ?? { _tag: "Starting" }
      const play = yield* onWeb((h) => web.SessionShell(h, shellOptions(state), { scene: h.p.children(scene) }))
      yield* play.click(button(label))
      expect(play.root.model()?.at(-1)).toBe(what)
    }
  })

  itOnPhone("draws every state on iOS, and sends an answer", function* () {
    for (const state of everyState) {
      const play = yield* onPhone((h) =>
        native.SessionShell(h, shellOptions(state, { layout: "phone" }), {
          scene: h.text.children(scene),
          summary: h.text.children(summary)
        })
      )
      expect(play.root.text().includes(summary)).toBe(state._tag === "Ended")
      if (state._tag !== "AwaitingAnswer") continue
      yield* play.fire(named("Send"), "press", touch)
      expect(play.root.model()?.at(-1)).toBe("sent")
    }
  })
})
