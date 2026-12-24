import { describe, expect, it } from "@effect/vitest"
import { color } from "@tutor/design-system/tui"
import { Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { at, field, open, pass, path } from "./support/app.ts"
import { type Answer, type FakeTutor, fakeTutor, moved, refused, turnOf } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const STAGE = "GET /api/courses/meno/stage"
const ANSWERS = "/api/sessions/session-1/answers"
const STEER = "/api/sessions/session-1/steer"
const TURN = "/api/agent/turn"

/** The server's word that it has the answer it was sent. */
const took: Answer = ({ body }) => {
  const { beatId } = JSON.parse(body)
  return { answer: { answerId: "answer-1", beatId, sessionId: "session-1", submittedAt: wire.at }, ownNode: null }
}

/** Claude Code teaching the Meno, with these beats on the stage. */
const taught = (beats: ReadonlyArray<object>, answers: Record<string, Answer> = {}, url = "/sessions/meno") => {
  const tutor = fakeTutor({
    "GET /api/courses/meno": () => wire.taught,
    [STAGE]: () => wire.session(...beats),
    [`POST ${ANSWERS}`]: took,
    [`POST ${STEER}`]: ({ body }) => ({ ...JSON.parse(body), sessionId: "session-1", beatId: "beat-1", at: wire.at }),
    ...answers
  })
  return { tutor, layer: at(url, tutor) }
}

/** Nobody teaching, so the tutor here does. */
const aloneAt = (url: string, ...events: ReadonlyArray<object>) => {
  const tutor = fakeTutor({ [`POST ${TURN}`]: () => turnOf(...events) })
  return { tutor, layer: at(url, tutor) }
}
const alone = (...events: ReadonlyArray<object>) => aloneAt("/sessions/meno", ...events)

const sent = (tutor: FakeTutor, to: string) => tutor.to("POST", to).map(({ body }) => JSON.parse(body))
const exactly = (words: string) => Locator.text(words, { exact: true })
const answer = field("Your answer")
/** Words still to be said are on the stage already, in a colour that says so. */
const waitingWords = (play: Effect.Success<typeof open>) =>
  play.root.all(Locator.tag("span")).filter(({ props }) => props?.["fg"] === color.textWaiting)

describe("Answering on the stage", () => {
  it.effect("picks a choice by its number, which doesn't change screens, and sends it", () => {
    const { layer, tutor } = taught([wire.asksChoice])
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("f")
      yield* play.pressKey("2")
      expect(path(play)).toEqual(["Session"])
      yield* play.click(exactly("Send"))
      yield* pass("1 second")
      expect(sent(tutor, ANSWERS)).toMatchObject([{ beatId: "beat-2", pickedChoice: "late" }])
      expect(play.root.text()).toContain("Claude Code")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("takes words from the keyboard, with a to start and Enter to send", () => {
    const { layer, tutor } = taught([wire.asksWords])
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("a")
      yield* play.expect(answer).toBeFocused()
      // Letters and numbers are words here: none of them steers, pauses or goes anywhere.
      yield* play.type("the 3rd, he skips half knowing")
      yield* play.fire(Locator.tag("input"), "enter", { value: "the 3rd, he skips half knowing" })
      yield* pass("1 second")
      expect(path(play)).toEqual(["Session"])
      expect(sent(tutor, STEER)).toEqual([])
      expect(sent(tutor, ANSWERS)).toMatchObject([{ text: "the 3rd, he skips half knowing" }])
      yield* play.expect(answer).toHaveValue("")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("points at a part of the stage", () => {
    const { layer, tutor } = taught([wire.asksWords])
    return Effect.gen(function* () {
      const play = yield* open
      // While the words are still coming, the stage only shows what they're about.
      yield* play.pressKey("f")
      yield* play.click(Locator.text("If you know it, you need not inquire."))
      yield* play.click(exactly("Send"))
      yield* pass("1 second")
      expect(sent(tutor, ANSWERS)).toMatchObject([{ pickedNodeId: "p2" }])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("keeps what was written when it doesn't send, and tries again as the same answer", () => {
    const { layer, tutor } = taught([wire.asksWords], { [`POST ${ANSWERS}`]: () => refused(503) })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click(answer)
      yield* play.type("half knowing")
      yield* play.click(exactly("Send"))
      yield* pass("1 second")
      expect(play.root.text()).toContain("It didn't send.")
      yield* play.expect(answer).toHaveValue("half knowing")
      tutor.answers[`POST ${ANSWERS}`] = took
      yield* play.click(exactly("Send"))
      yield* pass("1 second")
      const [first, again] = sent(tutor, ANSWERS)
      expect(again).toEqual(first)
      expect(play.root.text()).not.toContain("It didn't send.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("Steering", () => {
  it.effect("asks for harder, easier, or just to be told", () => {
    const { layer, tutor } = taught([wire.asksWords])
    return Effect.gen(function* () {
      const play = yield* open
      for (const key of ["h", "e", "j"]) {
        yield* play.pressKey(key)
        yield* pass("1 second")
      }
      expect(sent(tutor, STEER).map(({ signal }) => signal)).toEqual(["harder", "easier", "just_tell_me"])
      expect(sent(tutor, STEER)[0]).toMatchObject({ signal: "harder" })
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("What the tutor took the learner to mean", () => {
  it.effect("changes with c and a pick, which goes to the tutor", () => {
    const { layer, tutor } = taught([wire.guesses])
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("I took that to mean he forgets half knowing.")
      yield* play.pressKey("c")
      yield* play.click(Locator.text("He plays with words"))
      yield* pass("1 second")
      expect(sent(tutor, ANSWERS)).toMatchObject([{ pickedNodeId: "p3", pickedChoice: "words" }])
      expect(play.root.text()).toContain("he plays with words")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("stays as it was after Escape, which doesn't leave the session", () => {
    const { layer, tutor } = taught([wire.guesses])
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("c")
      yield* play.pressKey("escape")
      expect(path(play)).toEqual(["Session"])
      expect(play.root.text()).toContain("he forgets half knowing")
      expect(play.root.text()).not.toContain("He plays with words")
      expect(sent(tutor, ANSWERS)).toEqual([])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("shows why with w", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("w")
      expect(play.root.text()).toContain("He treats knowing as all or nothing.")
      yield* play.pressKey("escape")
      expect(play.root.text()).not.toContain("He treats knowing as all or nothing.")
      expect(path(play)).toEqual(["Session"])
    }).pipe(Effect.provide(taught([wire.guesses]).layer), Effect.scoped)
  )
})

describe("The words as they're said", () => {
  it.effect("come one at a time, stop with p, and all show with f", () =>
    Effect.gen(function* () {
      const play = yield* open
      const waiting = () => waitingWords(play).length
      const atFirst = waiting()
      expect(atFirst).toBeGreaterThan(0)
      yield* pass("1 second")
      const later = waiting()
      expect(later).toBeLessThan(atFirst)
      yield* play.pressKey("p")
      yield* pass("1 minute")
      expect(waiting()).toBe(later)
      expect(play.root.text()).toContain("Go on")
      yield* play.pressKey("f")
      expect(waiting()).toBe(0)
    }).pipe(Effect.provide(taught([wire.asksWords]).layer), Effect.scoped)
  )

  it.effect("finish by themselves", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* pass("30 seconds")
      expect(waitingWords(play)).toEqual([])
      expect(play.root.text()).not.toContain("Show all of it")
    }).pipe(Effect.provide(taught([wire.asksWords]).layer), Effect.scoped)
  )
})

describe("Looking back", () => {
  it.effect("goes to an earlier beat with [ and returns to now with Escape", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("f")
      yield* play.pressKey("[")
      expect(play.root.text()).toContain("Step 1 of 2")
      expect(play.root.text()).toContain("So inquiry is impossible.")
      yield* play.pressKey("escape")
      expect(path(play)).toEqual(["Session"])
      expect(play.root.text()).toContain("Step 2 of 2")
      yield* play.pressKey("[")
      yield* play.pressKey("]")
      expect(play.root.text()).toContain("Step 2 of 2")
    }).pipe(Effect.provide(taught([wire.asksWords, wire.asksChoice]).layer), Effect.scoped)
  )
})

describe("A diagram", () => {
  it.effect("is drawn, and o says it in words", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Don't know it")
      expect(play.root.text()).not.toContain("Not knowing it does too")
      yield* play.pressKey("o")
      expect(play.root.text()).toContain("Not knowing it does too")
    }).pipe(Effect.provide(taught([wire.diagram]).layer), Effect.scoped)
  )
})

describe("The live socket", () => {
  it.effect("carries the sign-in, and a change on the server shows the new beat", () => {
    const { layer, tutor } = taught([wire.asksWords])
    return Effect.gen(function* () {
      const play = yield* open
      const [socket] = tutor.sockets
      expect(socket?.url).toBe("wss://tutor.test/api/live?course=meno")
      expect(socket?.headers["authorization"]).toMatch(/^Bearer stp_/)
      tutor.answers[STAGE] = () => wire.session(wire.asksWords, wire.diagram)
      socket?.says(moved)
      yield* pass("1 second")
      expect(play.root.text()).toContain("Step 2 of 2")
      expect(play.root.text()).toContain("Don't know it")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says when it drops, connects again, and shows what was missed", () => {
    const { layer, tutor } = taught([wire.asksWords])
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("f")
      tutor.answers["GET /api/courses/meno"] = () => refused(502)
      tutor.answers[STAGE] = () => wire.session(wire.asksWords, wire.diagram)
      tutor.sockets[0]?.drops()
      yield* pass("0 seconds")
      expect(play.root.text()).toContain("You're offline.")
      expect(play.root.text()).toContain("So inquiry is impossible.")
      tutor.answers["GET /api/courses/meno"] = () => wire.taught
      yield* pass("30 seconds")
      expect(tutor.sockets.length).toBeGreaterThan(1)
      expect(play.root.text()).toContain("Step 2 of 2")
      expect(play.root.text()).not.toContain("You're offline.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("The tutor here", () => {
  const beat = { _tag: "BeatReady", beat: wire.hostedBeat }

  it.effect("starts with Enter, and its beat comes onto the stage", () => {
    const { layer, tutor } = alone({ _tag: "TextDelta", text: "Let's begin." }, beat, wire.done)
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Nobody is teaching this course right now.")
      yield* play.pressKey("return")
      yield* pass("1 second")
      expect(sent(tutor, TURN)).toMatchObject([
        { courseId: "meno", message: "Start a session with me on this course." }
      ])
      expect(play.root.text()).toContain("So inquiry is impossible.")

      // The next answer is the next thing said to it.
      yield* play.click(Locator.text("If you know it, you need not inquire."))
      yield* play.click(answer)
      yield* play.type("this one")
      yield* play.click(exactly("Send"))
      yield* pass("1 second")
      expect(sent(tutor, TURN)[1]?.message).toBe("If you know it, you need not inquire.\nthis one")
      expect(sent(tutor, ANSWERS)).toEqual([])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("begins with the review the learner came for, once", () => {
    const { layer, tutor } = aloneAt("/sessions/meno?review=paradox", beat, wire.done)
    return Effect.gen(function* () {
      const play = yield* open
      yield* pass("1 minute")
      expect(sent(tutor, TURN).map(({ message }) => message)).toEqual([`Review "Meno's paradox" with me. It's due.`])
      expect(play.root.text()).toContain("So inquiry is impossible.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("asks for no review while the learner's own agent is teaching", () => {
    const { layer, tutor } = taught([wire.asksWords], {}, "/sessions/meno?review=paradox")
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Which premise is the weak one?")
      expect(sent(tutor, TURN)).toEqual([])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says what went wrong, and sends the same thing again", () => {
    const { layer, tutor } = alone({ _tag: "Failed", error: "Busy", message: "The tutor is busy. Try again soon." })
    return Effect.gen(function* () {
      const play = yield* open
      // The play holds a starting focus as OpenTUI does by itself, so this goes straight to the field.
      yield* play.fire(field("Talk to the tutor"), "input", { value: "what is virtue?" })
      yield* play.click(exactly("Send"))
      yield* pass("1 second")
      expect(play.root.text()).toContain("The tutor is busy. Try again soon.")
      tutor.answers[`POST ${TURN}`] = () => turnOf({ _tag: "TextDelta", text: "Meno asked that too." }, wire.done)
      yield* play.click("Send it again")
      yield* pass("1 second")
      expect(sent(tutor, TURN).map(({ message }) => message)).toEqual(["what is virtue?", "what is virtue?"])
      expect(play.root.text()).toContain("Meno asked that too.")
      expect(play.root.text()).not.toContain("The tutor is busy")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("is cut off when the stream ends early", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("return")
      yield* pass("1 second")
      expect(play.root.text()).toContain("The tutor was cut off.")
    }).pipe(Effect.provide(alone({ _tag: "TextDelta", text: "Let's" }).layer), Effect.scoped)
  )
})
