import { Schema } from "effect"
import { SessionView } from "../src/session/SessionFeed.ts"

export const beatA = "b_" + "a".repeat(64)
export const beatB = "b_" + "b".repeat(64)

/** The Meno beat from the store's tests, as the page receives it. */
export const menoBeat = {
  skillId: "meno",
  madeBy: "agent",
  captions: ["Meno says inquiry is impossible.", "It rests on the first premise."],
  scene: {
    _tag: "Diagram",
    nodes: [
      { id: "p1", text: "You either know a thing or you don't.", why: "Meno's first premise.", step: 1, signal: { link: "link1" } },
      { id: "p2", text: "If you know it, you can't inquire into it.", why: "Meno's second premise." },
      {
        id: "p3",
        text: "If you don't, you can't inquire either.",
        why: "Meno's third premise.",
        guess: { stated: "I read your example as half knowing.", alternatives: ["Knowing", "Not knowing"] }
      },
      { id: "c", text: "So inquiry is impossible.", why: "What Meno concludes." }
    ],
    joins: [{ from: ["p1", "p2", "p3"], to: "c" }]
  },
  cues: [{ caption: 1, word: 3, step: 1 }],
  ask: { _tag: "stage", prompt: "Which premise would you question?", pick: "node" }
}

const choiceBeat = {
  ...menoBeat,
  captions: ["Pick one."],
  cues: [],
  ask: {
    _tag: "choice",
    prompt: "Which is weakest?",
    options: [
      { id: "o1", text: "The first premise", why: "It leaves no middle case." },
      { id: "o2", text: "The third premise", why: "It assumes you can't recognise what you find." }
    ]
  }
}

const shown = (beatId: string, beat: unknown, answer: unknown = null) => ({
  beatId,
  shownAt: "2026-12-17T12:00:00.000Z",
  beat,
  answer
})

const encoded = (beats: ReadonlyArray<unknown>, session: unknown = {
  sessionId: "s1",
  agent: "Claude Code",
  startedAt: "2026-12-17T11:59:00.000Z",
  ended: false
}) => ({ courseId: "meno", title: "Meno's paradox", seq: 7, session, beats })

const decode = Schema.decodeUnknownSync(SessionView)

export const oneBeat = decode(encoded([shown(beatA, menoBeat)]))
export const answeredBeat = decode(encoded([
  shown(beatA, menoBeat, { text: "The first one", picked: ["p1"], pickedText: ["You either know a thing or you don't."], at: "2026-12-17T12:01:00.000Z" })
]))
export const twoBeats = decode(encoded([
  shown(beatA, menoBeat, { text: "The first one", picked: ["p1"], pickedText: ["You either know a thing or you don't."], at: "2026-12-17T12:01:00.000Z" }),
  shown(beatB, choiceBeat)
]))
export const noSession = decode(encoded([], null))
export const ended = decode(encoded([shown(beatA, menoBeat)], { sessionId: "s1", agent: "Claude Code", startedAt: "2026-12-17T11:59:00.000Z", ended: true }))
