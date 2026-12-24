import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Result, Schema } from "effect"
import {
  AnswerContent,
  AnswerText,
  BeatDraft,
  BeatId,
  MAX_ANSWERS_PER_SESSION,
  MAX_BEATS_PER_SESSION,
  MAX_OWN_NODES,
  NodeId,
  StageBeat,
  StageScene
} from "../src/beat.ts"
import {
  decideRemoveOwnNode,
  decideShowBeat,
  decideSteerSession,
  decideSubmitAnswer,
  decideUpdateStage,
  type StageState
} from "../src/deciders/stage.ts"
import { pressable } from "../src/scene.ts"
import { SessionHandle, SkillId } from "../src/ids.ts"
import { a, b, course, day, failureOf, session, uuid } from "./fixtures.ts"

const part = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  text: `Text of ${id}`,
  madeBy: "source",
  ...over
})

const scenes = {
  ArgumentMap: {
    _tag: "ArgumentMap",
    label: "Meno's argument",
    layout: "converging",
    premises: [part("p1", { signal: { link: "link1" } }), part("p2")],
    conclusion: part("c"),
    additions: [{ under: "p1", part: part("x1", { madeBy: "tutor", why: "It shows the first premise at work." }) }]
  },
  Timeline: {
    _tag: "Timeline",
    label: "Socrates' last year",
    axis: "horizontal",
    points: [
      { ...part("trial"), when: { words: "Early 399 BCE" } },
      { ...part("now"), when: { at: "2026-12-01T10:00:00.000Z", form: "relative" }, detail: "Your last session" }
    ],
    range: { from: "trial", to: "now", text: "What the dialogue covers" }
  },
  CodeWalk: {
    _tag: "CodeWalk",
    label: "A fold",
    firstLine: 40,
    lines: [
      {
        tokens: [
          { kind: "keyword", text: "const " },
          { kind: "plain", text: "all: Array<string> = []" }
        ]
      },
      { tokens: [{ kind: "plain", text: "  return all" }], signal: { state: "attention" } }
    ],
    note: { line: 41, part: part("n1", { madeBy: "tutor", why: "It's the line that matters." }) }
  },
  Diagram: {
    _tag: "Diagram",
    label: "How a check moves a level",
    nodes: [part("check"), part("level")],
    edges: [{ from: "check", to: "level", words: "raises" }],
    outline: [
      { text: "A check", depth: 0 },
      { text: "raises the level", depth: 1 }
    ],
    signals: { check: { link: "link1" }, "check>level": { state: "agree" } },
    board: { direction: "right", shapes: { level: "diamond" }, groups: [{ id: "g", label: "Both", nodes: ["check"] }] }
  },
  ArtifactBlocks: {
    _tag: "ArtifactBlocks",
    label: "Recall over a week",
    blocks: [
      { _tag: "Prose", id: "intro", says: [{ text: "Recall falls fast.", marks: [{ phrase: "falls", signal: {} }] }] },
      { _tag: "Quote", id: "q", text: "Seeking is remembering.", from: "Meno 81d" },
      { _tag: "Code", id: "code", label: "Code", firstLine: 1, lines: [{ tokens: [] }] },
      {
        _tag: "LinePlot",
        id: "plot",
        label: "Recall",
        x: { from: 0, to: 7 },
        y: { from: 0, to: 1 },
        points: [
          { x: 0, y: 1 },
          { x: 7, y: 0.4 }
        ],
        target: { at: 0.9, label: "90%" },
        marks: [{ x: 2, y: 0.9, form: "ring", attention: true }]
      },
      { _tag: "BarPlot", id: "bars", label: "Reviews", bars: [{ key: "mon", value: 3, words: "3 on Monday" }] },
      { _tag: "Graph", id: "g", label: "Links", nodes: [part("g1"), part("g2")], edges: [{ from: "g1", to: "g2" }] },
      { _tag: "Facts", id: "facts", facts: [{ label: "Due", value: "Tuesday" }] },
      {
        _tag: "Choice",
        id: "pick",
        prompt: "When should you review?",
        choices: [
          { value: "now", label: "Now" },
          { value: "later", label: "In two days" }
        ]
      }
    ]
  },
  Passage: {
    _tag: "Passage",
    label: "Meno's paradox",
    source: "Meno, Jowett",
    units: [
      { ref: "80d", text: "And how will you inquire, Socrates?", heading: "The paradox" },
      { ref: "80e", text: "I know, Meno, what you mean." }
    ],
    phrases: [{ ref: "80d", words: "how will you inquire", signal: { link: "link1" } }]
  }
} as const

const draftOf = (over: Record<string, unknown> = {}) =>
  Schema.decodeUnknownSync(BeatDraft)({
    skillId: a,
    title: "Two premises",
    scene: scenes.ArgumentMap,
    captions: [
      { text: "Meno says you can't look for it.", marks: [{ phrase: "can't look", signal: { link: "link1" } }] }
    ],
    ask: { _tag: "Stage", says: { text: "Which premise would you give up?" } },
    citations: [{ label: "Meno 80d", title: "Meno, Jowett" }],
    ...over
  })

const contentOf = Schema.decodeUnknownSync(AnswerContent)
const node = (id: string) => NodeId.make(id)

const empty: StageState = {
  session: Option.some({ sessionId: session, courseId: course, skills: [a, b] }),
  beats: [],
  answers: [],
  ownNodes: []
}
const closed: StageState = { ...empty, session: Option.none() }

const shown = (n: number, over: Record<string, unknown> = {}, state = empty) =>
  Result.getOrThrow(decideShowBeat(state, { sessionId: session, eventId: uuid(n), at: day(1), draft: draftOf(over) }))
const withBeat = (over: Record<string, unknown> = {}): StageState & { readonly beat: StageBeat } => {
  const beat = shown(1, over)
  return { ...empty, beats: [beat], beat }
}

const show = (state: StageState, over: Record<string, unknown> = {}, n = 1) =>
  decideShowBeat(state, { sessionId: session, eventId: uuid(n), at: day(1), draft: draftOf(over) })
const answer = (state: StageState, content: unknown, n = 5, beatId = state.beats[0]!.beatId) =>
  decideSubmitAnswer(state, { sessionId: session, eventId: uuid(n), at: day(2), beatId, content: contentOf(content) })
const update = (state: StageState, over: Partial<Parameters<typeof decideUpdateStage>[1]>, n = 7) =>
  decideUpdateStage(state, {
    sessionId: session,
    eventId: uuid(n),
    at: day(2),
    beatId: state.beats[0]!.beatId,
    ...over
  })
const problemsIn = (over: Record<string, unknown>) => {
  const failure = failureOf(show(empty, over))
  return failure._tag === "BeatRejected" ? failure.problems.join("; ") : failure._tag
}

describe("a beat's schema", () => {
  it.effect.each(Object.entries(scenes))("keeps a %s scene through JSON and back", ([tag, scene]) =>
    Effect.gen(function* () {
      const beat = shown(1, { scene, cues: [] })
      expect(beat.scene._tag).toBe(tag)
      const json = yield* Schema.encodeUnknownEffect(Schema.fromJsonString(StageBeat))(beat)
      expect(yield* Schema.decodeEffect(Schema.fromJsonString(StageBeat))(json)).toEqual(beat)
    })
  )

  it("refuses a scene it has no drawing for, HTML among them", () => {
    const decode = Schema.decodeUnknownResult(StageScene)
    expect(Result.isFailure(decode({ _tag: "Html", label: "Free", html: "<b>hi</b>" }))).toBe(true)
  })

  it.each([
    ["a caption", { captions: [{ text: "Look <img src=x onerror=alert(1)> here" }] }],
    ["a title", { title: "<script>alert(1)</script>" }],
    ["a question", { ask: { _tag: "Words", says: { text: "Why <b>so</b>?" } } }],
    ["a part", { scene: { ...scenes.ArgumentMap, conclusion: part("c", { text: "<svg onload=x>" }) } }],
    ["a link", { captions: [{ text: "See https://example.com/x" }] }],
    ["an empty caption", { captions: [{ text: "\u200b" }] }],
    ["an id", { scene: { ...scenes.ArgumentMap, conclusion: part("c>d") } }],
    ["the learner's own mark", { captions: [{ text: "Mine", marks: [{ phrase: "Mine", signal: { state: "own" } }] }] }]
  ])("refuses markup or links in %s", (_, over) => {
    expect(() => draftOf(over)).toThrow()
  })

  it("keeps code as it was written, and refuses what a reader can't see in it", () => {
    const code = (text: string) => ({
      scene: { ...scenes.CodeWalk, lines: [{ tokens: [{ kind: "plain", text }] }], note: undefined }
    })
    const { scene } = draftOf({ scene: { ...scenes.CodeWalk } })
    expect(
      scene._tag === "CodeWalk" && scene.lines.map(({ tokens }) => tokens.map(({ text }) => text).join(""))
    ).toEqual(["const all: Array<string> = []", "  return all"])
    expect(() => draftOf(code("a\u202eb"))).toThrow()
    expect(() => draftOf(code("a\nb"))).toThrow()
  })

  it("holds an answer's text to plain words", () => {
    const decode = Schema.decodeUnknownResult(AnswerText)
    expect(decode("  The second one  ")).toEqual(Result.succeed("The second one"))
    expect(Result.isFailure(decode("<b>two</b>"))).toBe(true)
    expect(Result.isFailure(decode(""))).toBe(true)
    expect(Result.isFailure(decode("x".repeat(601)))).toBe(true)
  })
})

describe("what can be pressed", () => {
  it.each([
    ["ArgumentMap", ["p1", "p2", "c", "x1"]],
    ["Timeline", ["trial", "now"]],
    ["CodeWalk", ["40", "41", "n1"]],
    ["Diagram", ["check", "level"]],
    ["ArtifactBlocks", ["intro", "q", "code", "plot", "bars", "g", "facts", "pick", "g1", "g2"]],
    ["Passage", ["80d", "80e"]]
  ] as const)("is every part of a %s", (tag, ids) => {
    expect(pressable(draftOf({ scene: scenes[tag] }).scene)).toEqual(ids)
  })
})

describe("showing a beat", () => {
  it("puts it after the last one, marked by nobody yet", () => {
    const first = shown(1)
    const second = Result.getOrThrow(show({ ...empty, beats: [first] }, { title: "Next" }, 2))
    expect(first).toMatchObject({ beatId: `beat_${uuid(1)}`, seq: 1, revision: 1, marks: [], focus: null })
    expect(first).toMatchObject({ sessionId: session, courseId: course, skillId: a, createdAt: day(1) })
    expect(second.seq).toBe(2)
  })

  it("needs an open session, and the one it names", () => {
    expect(failureOf(show(closed))._tag).toBe("SessionClosed")
    const other = decideShowBeat(empty, {
      sessionId: SessionHandle.make("s_2"),
      eventId: uuid(1),
      at: day(1),
      draft: draftOf()
    })
    expect(failureOf(other)).toMatchObject({ _tag: "SessionClosed", session: "s_2" })
  })

  it("needs a skill of the session's course", () => {
    expect(failureOf(show(empty, { skillId: SkillId.make("sk_z") }))._tag).toBe("UnknownSkill")
  })

  it("answers a retry with the beat it showed, even once it was marked", () => {
    const state = withBeat()
    expect(show(state)).toEqual(Result.succeed(state.beat))
    const marked = { ...state.beat, marks: [{ part: "p1", signal: null }], focus: "p1", revision: 2 }
    expect(show({ ...state, beats: [marked] })).toEqual(Result.succeed(marked))
    expect(failureOf(show(state, { title: "Another" }))).toMatchObject({ _tag: "IdempotencyConflict", key: uuid(1) })
  })

  it("stops at the cap", () => {
    const beat = shown(1)
    const beats = Array.from({ length: MAX_BEATS_PER_SESSION }, (_, i) => ({ ...beat, seq: i + 1 }))
    expect(failureOf(show({ ...empty, beats }, {}, 2))).toMatchObject({
      _tag: "StageFull",
      of: "beats",
      limit: MAX_BEATS_PER_SESSION
    })
  })

  it.each([
    ["two parts with one id", { scene: { ...scenes.ArgumentMap, conclusion: part("p1") } }, `id "p1" comes twice`],
    [
      "an edge to nowhere",
      { scene: { ...scenes.ArgumentMap, edges: [{ from: "p1", to: "z" }] } },
      `an edge names "z", which isn't in the scene`
    ],
    [
      "an addition under nothing",
      { scene: { ...scenes.ArgumentMap, additions: [{ under: "z", part: part("x") }] } },
      `addition "x" names "z"`
    ],
    [
      "a tutor's part without a why",
      { scene: { ...scenes.ArgumentMap, conclusion: part("c", { madeBy: "tutor" }) } },
      `"c" is the tutor's and has no why`
    ],
    [
      "a range past the points",
      { scene: { ...scenes.Timeline, range: { from: "trial", to: "z", text: "All" } } },
      `the range names "z"`
    ],
    [
      "a note on no line",
      { scene: { ...scenes.CodeWalk, note: { line: 60, part: part("n") } } },
      `the note names "60"`
    ],
    [
      "a signal on nothing",
      { scene: { ...scenes.Diagram, signals: { z: { state: "agree" } } } },
      `a signal, shape or group names "z"`
    ],
    [
      "a phrase of no unit",
      { scene: { ...scenes.Passage, phrases: [{ ref: "90a", words: "x", signal: {} }] } },
      `a phrase names "90a"`
    ],
    ["a cue for nothing", { cues: [{ _tag: "Show", word: 1, part: "z" }] }, `a cue names "z"`],
    ["a cue after the last word", { cues: [{ _tag: "Show", word: 99, part: "p1" }] }, "a cue waits for word 99 of 7"],
    [
      "one choice twice",
      {
        ask: {
          _tag: "Choice",
          says: { text: "Which?" },
          choices: [
            { value: "y", label: "Yes" },
            { value: "y", label: "Also yes" }
          ]
        }
      },
      `choice "y" comes twice`
    ],
    [
      "a guess it doesn't offer",
      {
        guess: {
          under: "z",
          lead: "I read that as",
          value: "maybe",
          readings: [
            { value: "r1", words: "giving up p1" },
            { value: "r2", words: "giving up p2" }
          ]
        }
      },
      `the guess names "z", which isn't in the scene; the guess "maybe" isn't one of its readings`
    ]
  ])("refuses %s, and says so", (_, over, problem) => {
    expect(problemsIn(over)).toContain(problem)
  })

  it("says every problem at once", () => {
    expect(
      problemsIn({
        scene: { ...scenes.ArgumentMap, conclusion: part("p1") },
        cues: [{ _tag: "Show", word: 0, part: "z" }]
      })
    ).toBe(`id "p1" comes twice; a cue names "z", which isn't in the scene`)
  })
})

describe("updating the stage", () => {
  it("keeps one mark for each part, the last one sent", () => {
    const state = withBeat()
    const first = Result.getOrThrow(
      update(state, {
        signals: [
          { part: "p1", signal: { state: "agree" } },
          { part: "p2", signal: { state: "conflict" } }
        ],
        focus: "c"
      })
    ).beat
    expect(first).toMatchObject({ revision: 2, focus: "c" })
    const second = Result.getOrThrow(
      update({ ...state, beats: [first] }, { signals: [{ part: "p1", signal: null }], focus: null })
    ).beat
    expect(second).toMatchObject({ revision: 3, focus: null })
    expect(second.marks).toEqual([
      { part: "p2", signal: { state: "conflict" } },
      { part: "p1", signal: null }
    ])
    expect(second.scene).toEqual(state.beat.scene)
  })

  it("leaves the beat alone when nothing changes, as on a retry", () => {
    const state = withBeat()
    const change = {
      signals: [{ part: "p1", signal: { state: "agree" as const } }],
      ownNodes: [{ under: node("p1"), text: "My view" }]
    }
    const { added, beat } = Result.getOrThrow(update(state, change))
    expect(added).toMatchObject([{ nodeId: `own_${uuid(7)}`, under: "p1", text: "My view", skillId: a }])
    expect(update({ ...state, beats: [beat], ownNodes: added }, change)).toEqual(Result.succeed({ beat, added: [] }))
  })

  it("marks an edge the scene has", () => {
    const state = withBeat({ scene: scenes.Diagram })
    expect(Result.isSuccess(update(state, { focus: "check>level" }))).toBe(true)
    expect(failureOf(update(state, { focus: "level>check" }))).toMatchObject({ nodeId: "level>check" })
  })

  it.each([
    ["a mark", { signals: [{ part: "z", signal: null }] }],
    ["the focus", { focus: "z" }],
    ["an own node", { ownNodes: [{ under: node("z"), text: "Mine" }] }]
  ])("refuses %s on something that isn't there", (_, change) => {
    expect(failureOf(update(withBeat(), change))).toMatchObject({ _tag: "UnknownNode", nodeId: "z" })
  })

  it("is for the beat on the stage only", () => {
    const first = shown(1)
    const second = shown(2, {}, { ...empty, beats: [first] })
    const state = { ...empty, beats: [first, second] }
    expect(failureOf(update(state, { focus: "c" }))).toMatchObject({
      _tag: "BeatNotCurrent",
      beatId: first.beatId,
      current: second.beatId
    })
    expect(failureOf(update(state, { beatId: BeatId.make("beat_x") }))._tag).toBe("UnknownBeat")
    expect(failureOf(update({ ...state, session: Option.none() }, {}))._tag).toBe("SessionClosed")
  })

  it("has room for so many of the learner's own in a skill", () => {
    const state = withBeat()
    const { added } = Result.getOrThrow(update(state, { ownNodes: [{ under: node("p1"), text: "One" }] }))
    const ownNodes = Array.from({ length: MAX_OWN_NODES }, (_, i) => ({ ...added[0]!, nodeId: node(`own_${i}`) }))
    const another = { ownNodes: [{ under: node("p1"), text: "Over" }] }
    expect(failureOf(update({ ...state, ownNodes }, another))).toMatchObject({ _tag: "StageFull", of: "own nodes" })
    const elsewhere = ownNodes.map((own) => ({ ...own, skillId: b }))
    expect(Result.isSuccess(update({ ...state, ownNodes: elsewhere }, another))).toBe(true)
  })
})

describe("submitting an answer", () => {
  it("keeps a pick, and the learner's words under it", () => {
    const state = withBeat()
    const sent = Result.getOrThrow(
      answer(state, { pickedNodeId: "p2", text: "You can half know it", confidence: "high" })
    )
    expect(sent.answer).toMatchObject({ answerId: `answer_${uuid(5)}`, pickedNodeId: "p2", confidence: "high" })
    expect(sent.answer.submittedAt).toEqual(day(2))
    expect(sent.ownNode).toMatchObject({ nodeId: `own_${uuid(5)}`, under: "p2", text: "You can half know it" })
  })

  it("puts words without a pick under the conclusion, and only on a map", () => {
    const text = { text: "I don't buy it" }
    expect(Result.getOrThrow(answer(withBeat(), text)).ownNode).toMatchObject({ under: "c" })
    expect(Result.getOrThrow(answer(withBeat({ scene: scenes.Diagram }), text)).ownNode).toBeNull()
    const line = { ...text, pickedNodeId: "41" }
    expect(Result.getOrThrow(answer(withBeat({ scene: scenes.CodeWalk }), line)).ownNode).toBeNull()
  })

  it("can pick one of the learner's own, and then goes beside it", () => {
    const state = withBeat()
    const own = Result.getOrThrow(answer(state, { pickedNodeId: "p1", text: "Mine" })).ownNode!
    const next = answer({ ...state, ownNodes: [own] }, { pickedNodeId: own.nodeId, text: "More" }, 6)
    expect(Result.getOrThrow(next).ownNode).toMatchObject({ under: "p1" })
  })

  it("answers a retry with what was sent", () => {
    const state = withBeat()
    const { answer: first, ownNode } = Result.getOrThrow(answer(state, { pickedNodeId: "p1", text: "Mine" }))
    const after = { ...state, answers: [first], ownNodes: [ownNode!] }
    expect(answer(after, { pickedNodeId: "p1", text: "Mine" })).toEqual(Result.succeed({ answer: first, ownNode }))
    expect(failureOf(answer(after, { pickedNodeId: "p2" }))._tag).toBe("IdempotencyConflict")
  })

  it("takes a choice from the question, a guess or a block", () => {
    const readings = [
      { value: "r1", words: "giving up the first" },
      { value: "r2", words: "giving up the second" }
    ]
    const choices = [
      { value: "yes", label: "Yes" },
      { value: "no", label: "No" }
    ]
    const state = withBeat({
      scene: scenes.ArtifactBlocks,
      ask: { _tag: "Choice", says: { text: "Does it?" }, choices },
      guess: { under: "q", lead: "I read that as", value: "r1", readings }
    })
    for (const content of [
      { pickedChoice: "yes" },
      { pickedChoice: "r2" },
      { pickedChoice: "now", pickedNodeId: "pick" }
    ]) {
      expect(Result.isSuccess(answer(state, content))).toBe(true)
    }
    const wrong = failureOf(answer(state, { pickedChoice: "now", pickedNodeId: "q" }))
    expect(wrong).toMatchObject({ _tag: "BeatRejected", problems: [`"now" isn't one of the choices`] })
  })

  it("takes a stretch of a passage, in order", () => {
    const state = withBeat({ scene: scenes.Passage })
    const span = (startRef: string, endRef: string) => answer(state, { selectedSpan: { startRef, endRef } })
    expect(Result.isSuccess(span("80d", "80e"))).toBe(true)
    expect(Result.isSuccess(span("80e", "80e"))).toBe(true)
    expect(failureOf(span("80e", "80d"))._tag).toBe("BeatRejected")
    expect(failureOf(span("80d", "99z"))._tag).toBe("BeatRejected")
  })

  it("isn't an answer when there's only confidence in it", () => {
    for (const content of [{}, { confidence: "low" }]) {
      expect(failureOf(answer(withBeat(), content))).toMatchObject({ problems: ["the answer is empty"] })
    }
  })

  it("needs an open session, a beat of it and a part of that beat", () => {
    const state = withBeat()
    expect(failureOf(answer({ ...state, session: Option.none() }, { text: "Yes" }))._tag).toBe("SessionClosed")
    expect(failureOf(answer(state, { text: "Yes" }, 5, BeatId.make("beat_x")))._tag).toBe("UnknownBeat")
    expect(failureOf(answer(state, { pickedNodeId: "z" }))._tag).toBe("UnknownNode")
  })

  it("is kept when the map is full, and refused when the session is", () => {
    const state = withBeat()
    const { answer: first, ownNode } = Result.getOrThrow(answer(state, { text: "One" }))
    const ownNodes = Array.from({ length: MAX_OWN_NODES }, (_, i) => ({ ...ownNode!, nodeId: node(`own_${i}`) }))
    expect(Result.getOrThrow(answer({ ...state, ownNodes }, { text: "Two" }, 6)).ownNode).toBeNull()
    const answers = Array.from({ length: MAX_ANSWERS_PER_SESSION }, () => first)
    expect(failureOf(answer({ ...state, answers }, { text: "Two" }, 6))).toMatchObject({ of: "answers" })
  })
})

describe("steering and taking back", () => {
  it("keeps a steer with the beat that was up", () => {
    const steer = { sessionId: session, at: day(2), signal: "just_tell_me" } as const
    const state = withBeat()
    expect(decideSteerSession(state, steer)).toEqual(Result.succeed({ ...steer, beatId: state.beat.beatId }))
    expect(decideSteerSession(empty, steer)).toEqual(Result.succeed({ ...steer, beatId: null }))
    expect(failureOf(decideSteerSession(closed, steer))._tag).toBe("SessionClosed")
  })

  it("takes back only what's the learner's", () => {
    const state = withBeat()
    const own = Result.getOrThrow(answer(state, { text: "Mine" })).ownNode!
    const after = { ...state, ownNodes: [own] }
    const remove = (id: string, from: StageState = after) =>
      decideRemoveOwnNode(from, { sessionId: session, nodeId: node(id) })
    expect(remove(own.nodeId)).toEqual(Result.succeed(own))
    expect(failureOf(remove("p1"))).toMatchObject({ _tag: "UnknownNode", nodeId: "p1" })
    expect(failureOf(remove(own.nodeId, closed))._tag).toBe("SessionClosed")
  })

  it("gives every refusal a next step", () => {
    const state = withBeat()
    const failures = [
      failureOf(show(empty, { cues: [{ _tag: "Show", word: 0, part: "z" }] })),
      failureOf(update(state, { beatId: BeatId.make("beat_x") })),
      failureOf(update(state, { focus: "z" })),
      failureOf(update({ ...state, beats: [state.beat, { ...state.beat, beatId: BeatId.make("beat_2") }] }, {}))
    ]
    for (const { message } of failures) expect(message).toMatch(/^[^.]+\. .+\. Fix: .+\.$/u)
  })
})
