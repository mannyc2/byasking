import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Story } from "effect/ui/testing"
import {
  canAnswer,
  initialModel,
  isReplay,
  revealOf,
  SendAnswer,
  SessionMessage,
  SessionStageLogic,
  sessionState,
  stageBeat,
  stagePicture,
  stepOf,
  visibleNodes
} from "../src/session/SessionStage.logic.ts"
import { answeredBeat, beatA, beatB, oneBeat, twoBeats } from "./sessionFixture.ts"

const props = { courseId: "meno" }
const ids = (view: typeof oneBeat, model: typeof initialModel) => {
  const shown = stageBeat(view, model)!
  return visibleNodes(shown.beat, stepOf(shown.beat, revealOf(view, model, shown))).map((n) => n.id)
}

describe("SessionStage logic", () => {
  it.effect("plays the captions at reading pace and shows each part on its cue word", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: oneBeat, picture: [] })
      // The clock runs while the captions are coming out.
      assert.deepStrictEqual(s.subscriptions, [`clock:${JSON.stringify(beatA)}`])
      assert.deepStrictEqual(ids(oneBeat, s.model), ["p2", "p3", "c"])

      // Caption 0 has 5 words, then a breath, then caption 1's cue word 3.
      for (let i = 0; i < 5 + 1 + 3; i++) s.send(SessionMessage.Ticked({ beatId: beatA }))
      assert.deepStrictEqual(s.model.clock, { beatId: beatA, caption: 1, words: 3 })
      assert.deepStrictEqual(ids(oneBeat, s.model), ["p2", "p3", "c"])
      s.send(SessionMessage.Ticked({ beatId: beatA }))
      assert.deepStrictEqual(ids(oneBeat, s.model), ["p1", "p2", "p3", "c"])
      // The picture is drawn again with the new part, joined to the conclusion.
      assert.deepStrictEqual(stagePicture(oneBeat, s.model)!.nodes.map((n) => n.id), ["p1", "p2", "p3", "c"])
      assert.deepStrictEqual(stagePicture(oneBeat, s.model)!.joins, [{ from: ["p1", "p2", "p3"], to: "c" }])
      s.loaded("picture", [])

      // Two more words finish the beat; the next tick marks it played and the clock stops.
      s.send(SessionMessage.Ticked({ beatId: beatA })).send(SessionMessage.Ticked({ beatId: beatA }))
      assert.isTrue(revealOf(oneBeat, s.model, stageBeat(oneBeat, s.model)!).done)
      assert.deepStrictEqual(s.subscriptions, [])
      s.send(SessionMessage.Ticked({ beatId: beatA }))
      assert.deepStrictEqual(s.model.played, [beatA])
    }))

  it.effect("sends the parts pressed and the words typed as one answer", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: oneBeat, picture: [] })
      assert.isTrue(canAnswer(oneBeat, s.model))
      s.send(SessionMessage.PickedNode({ id: "p2" }))
        .send(SessionMessage.PickedNode({ id: "p1" }))
        .send(SessionMessage.PickedNode({ id: "p2" }))
        .send(SessionMessage.UpdatedDraft({ value: "  This one breaks  " }))
        .send(SessionMessage.RequestedSend())
        .expectExact(SendAnswer)
      assert.deepStrictEqual(s.pending[0]!.command.args, { courseId: "meno", beatId: beatA, text: "This one breaks", picked: ["p1"] })
      assert.isTrue(s.model.sending)
      s.resolve(SendAnswer, SessionMessage.SucceededSend({ beatId: beatA }))
      assert.strictEqual(s.model.draft, "")
      // Until the feed shows the answer, the stage already waits on the tutor.
      assert.strictEqual(sessionState(oneBeat, s.model), "tutor-thinking")
      assert.isFalse(canAnswer(oneBeat, s.model))
    }))

  it.effect("says what's missing instead of sending an empty answer", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: oneBeat, picture: [] })
      s.send(SessionMessage.RequestedSend())
      assert.strictEqual(s.model.error, "Press a part of the picture, or type your answer")
      s.send(SessionMessage.PickedNode({ id: "p1" }))
        .send(SessionMessage.PickedNode({ id: "p2" }))
        .send(SessionMessage.PickedNode({ id: "p3" }))
        .send(SessionMessage.PickedNode({ id: "c" }))
      assert.strictEqual(s.model.error, "Press up to three parts of the picture")
      assert.deepStrictEqual(s.model.picked.ids, ["p1", "p2", "p3"])
    }))

  it.effect("keeps the draft and shows why when the answer isn't taken", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: oneBeat, picture: [] })
      s.send(SessionMessage.UpdatedDraft({ value: "The first" }))
        .send(SessionMessage.RequestedSend())
        .expectExact(SendAnswer)
        .resolve(SendAnswer, SessionMessage.FailedSend({ message: "This question already has your answer" }))
      assert.strictEqual(s.model.error, "This question already has your answer")
      assert.strictEqual(s.model.draft, "The first")
      assert.isFalse(s.model.sending)
    }))

  it.effect("replays an earlier step without letting it be answered, then returns to now", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: twoBeats, picture: [] })
      assert.strictEqual(stageBeat(twoBeats, s.model)!.beatId, beatB)
      s.send(SessionMessage.RequestedStep({ index: 0 })).loaded("picture", [])
      assert.isTrue(isReplay(twoBeats, s.model))
      assert.strictEqual(stageBeat(twoBeats, s.model)!.beatId, beatA)
      assert.isFalse(canAnswer(twoBeats, s.model))
      s.send(SessionMessage.PickedNode({ id: "p2" }))
      assert.deepStrictEqual(s.model.picked.ids, [])
      // The replayed beat plays its captions again.
      assert.deepStrictEqual(s.subscriptions, [`clock:${JSON.stringify(beatA)}`])
      s.send(SessionMessage.ReturnedToLive()).loaded("picture", [])
      assert.isTrue(canAnswer(twoBeats, s.model))
      s.send(SessionMessage.PickedOption({ id: "o2" }))
      assert.deepStrictEqual(s.model.picked, { beatId: beatB, ids: ["o2"] })
    }))

  it.effect("turns a changed reading into the start of an answer, and opens the tutor's reason", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: oneBeat, picture: [] })
      s.send(SessionMessage.RequestedChange({ id: "p3" }))
      assert.strictEqual(s.model.changing, "p3")
      s.send(SessionMessage.ChoseReading({ id: "p3", text: "Knowing" }))
      assert.strictEqual(s.model.draft, "I meant: Knowing")
      s.send(SessionMessage.OpenedMenu({ id: "c" })).send(SessionMessage.PickedAction({ id: "c", action: "why" }))
      assert.strictEqual(s.model.why, "c")
      assert.isNull(s.model.menu)
    }))

  it.effect("waits on the tutor once the live beat has the learner's answer", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(SessionStageLogic, props)
      s.given(initialModel, { session: answeredBeat, picture: [] })
      assert.strictEqual(sessionState(answeredBeat, s.model), "tutor-thinking")
      assert.isFalse(canAnswer(answeredBeat, s.model))
    }))
})
