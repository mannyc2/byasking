import { describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { sessionCourse } from "../src/route.ts"
import type { SessionView } from "../src/session/SessionFeed.ts"
import { drawingLayer, drawPicture } from "../src/session/SessionPicture.ts"
import { initialModel, SendAnswer, SessionMessage, type SessionModel, stagePicture } from "../src/session/SessionStage.logic.ts"
import { SessionStageNoDeps } from "../src/session/SessionStage.web.ts"
import { answeredBeat, beatA, beatB, ended, noSession, oneBeat, twoBeats } from "./sessionFixture.ts"

const props = { courseId: "meno" }
const answerBox = HtmlLocator.role("textbox", { name: "Your answer" })
const premise2 = HtmlLocator.role("button", { name: "If you know it, you can't inquire into it." })

/** The picture the page would draw for this view and Model, drawn for real with effect-diagram. */
const drawn = (view: SessionView, model: SessionModel) =>
  drawPicture(stagePicture(view, model)!).pipe(Effect.provide(drawingLayer))

const played = { ...initialModel, played: [beatA] }

describe("SessionStage", () => {
  it.effect("shows the beat's picture, captions and question, and sends a pressed part with typed words", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionStageNoDeps, props)
      s.given(played, { session: oneBeat, picture: yield* drawn(oneBeat, played) })
        .expect(Locator.text("Meno's paradox")).toExist()
        .expect(HtmlLocator.role("img", { name: "The tutor's picture" })).toExist()
        .expect(Locator.text("Live")).toExist()
        .expect(Locator.text("Which premise would you question?")).toExist()
        .expect(Locator.text("Step 1 of 1")).toExist()
        .click(premise2)
        .expect(premise2).toHaveAttributes({ "aria-pressed": "true" })
        .type(answerBox, "This one")
        .submit(answerBox)
        .expectExact(SendAnswer)
        .expect(HtmlLocator.role("status")).toHaveText("Sending your answer.")
        .resolve(SendAnswer, SessionMessage.SucceededSend({ beatId: beatA }))
        .expect(answerBox).toBeAbsent()
        .expect(Locator.text("The tutor has your answer.")).toExist()
    }))

  it.effect("keeps the question back and the first premise off the stage until their words come", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionStageNoDeps, props)
      s.loaded("session", oneBeat).loaded("picture", [])
        .expect(Locator.text("Which premise would you question?")).toBeAbsent()
        .expect(HtmlLocator.role("button", { name: "You either know a thing or you don't." })).toBeAbsent()
        .expect(premise2).toExist()
    }))

  it.effect("shows an empty answer's reason as an alert", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionStageNoDeps, props)
      s.given(played, { session: oneBeat, picture: [] })
        .submit(answerBox)
        .expect(HtmlLocator.role("alert")).toHaveText("Press a part of the picture, or type your answer")
    }))

  it.effect("draws the learner's answer into the picture as their own node", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionStageNoDeps, props)
      s.given(played, { session: answeredBeat, picture: yield* drawn(answeredBeat, played) })
        .expect(Locator.text("“The first one”")).toExist()
        .expect(HtmlLocator.role("button", { name: "You either know a thing or you don't." })).toBeAbsent()
        .expect(answerBox).toBeAbsent()
    }))

  it.effect("replays an earlier step from the dots", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(SessionStageNoDeps, props)
      s.given({ ...initialModel, played: [beatA, beatB] }, { session: twoBeats, picture: [] })
        .expect(HtmlLocator.role("button", { name: "The third premise" })).toExist()
        .click(HtmlLocator.role("button", { name: "Step 1 of 2" }))
        .loaded("picture", [])
        .expect(Locator.text("Replaying step 1")).toExist()
        .expect(answerBox).toBeAbsent()
        .click(HtmlLocator.role("button", { name: "Back to now" }))
        .loaded("picture", [])
        .expect(answerBox).toExist()
    }))

  it.effect("says plainly when there's no session yet, and when it has ended", () =>
    Effect.gen(function*() {
      const a = yield* HtmlScene.make(SessionStageNoDeps, props)
      a.loaded("session", noSession)
        .expect(Locator.text("No session yet. When your agent starts one for this course, it shows here.")).toExist()
      const b = yield* HtmlScene.make(SessionStageNoDeps, props)
      b.loaded("session", ended).loaded("picture", []).expect(Locator.text("This session has ended.")).toExist()
        .expect(answerBox).toBeAbsent()
    }))
})

describe("routes", () => {
  it("sends /session/<course> to the session screen", ({ expect }) => {
    expect(sessionCourse("/session/meno")).toBe("meno")
    expect(sessionCourse("/session/meno/")).toBe("meno")
    expect(sessionCourse("/")).toBeNull()
    expect(sessionCourse("/session/Meno")).toBeNull()
  })
})
