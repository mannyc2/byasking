import { describe, expect, it } from "@effect/vitest"
import { CourseStage } from "@tutor/core/ports/StageStore"
import { AgentStreamEvent } from "@tutor/core/hosted/events"
import { CourseView } from "@tutor/core/views"
import { CourseId, SkillId } from "@tutor/domain"
import { DateTime, Effect, Schema } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { SessionPageNoDeps } from "../src/pages/Session.ts"
import { TurnLost } from "@tutor/client/hostedTurn"
import { RunTurn } from "../src/session/agentStream.ts"
import { SessionMessage } from "../src/session/definition.ts"
import { emptyStage } from "./support/stage.ts"
import { logic } from "./support/api.ts"
import { heading } from "./support/app.ts"
import { type LiveCourse } from "@tutor/client/stage"

const courseId = CourseId.make("logic")
const review = SkillId.make("truth-tables")
const now = DateTime.makeZonedUnsafe("2026-12-19T09:30:00Z", { timeZone: "Europe/Athens" })
const eventOf = Schema.decodeUnknownSync(AgentStreamEvent)
const message = 'Review "Truth tables" with me. It\'s due.'
const what = HtmlLocator.role("textbox", { name: "What to work on" })

/** The course with its one skill due at this time. */
const live = (dueAt: string | null): LiveCourse => ({
  course: Schema.decodeSync(Schema.toCodecJson(CourseView))({
    ...logic,
    skills: [{ skillId: review, name: "Truth tables", prerequisites: [], level: 2, dueAt, misconceptions: [] }]
  }),
  stage: Schema.decodeUnknownSync(CourseStage)(emptyStage(courseId)),
  connected: true
})
/** The page once it knows the course and the time. It has dropped the review from its address by then. */
const opened = (dueAt: string | null) =>
  Effect.map(HtmlScene.make(SessionPageNoDeps, { courseId, review }), (s) => {
    s.loaded("live", live(dueAt)).expect(Locator.text("Starting your review.")).toExist()
    return s.subscription("now", SessionMessage.Ticked({ now })).resolve(Router.Replace, "navigated")
  })
const asks = (s: { readonly pending: ReadonlyArray<{ readonly command: unknown }> }) =>
  s.pending.flatMap(({ command }) => {
    const { args } = command as { readonly args?: { readonly message?: string } }
    return args?.message === undefined ? [] : [args.message]
  })

describe("a session opened to review a skill", () => {
  it.effect("asks our tutor for it at once, and once only, and is named after the skill", () =>
    Effect.gen(function* () {
      const s = yield* opened("2026-12-19T08:00:00.000Z")
      expect(asks(s)).toEqual([message])
      s.expect(heading("Truth tables")).toExist()
      // They pressed a button, so nothing is quoted as theirs.
      s.expect(Locator.text(message, { exact: false })).toBeAbsent()
      s.next(RunTurn, eventOf({ _tag: "TextDelta", text: "When is a conditional false?" }))
      s.next(RunTurn, eventOf({ _tag: "Done", finishReason: "stop", inputTokens: 9, outputTokens: 8 })).end(RunTurn)
      s.expect(Locator.text("When is a conditional false?", { exact: false })).toExist()
      // The course read again, still due until the check is in, asks for nothing more.
      s.loaded("live", live("2026-12-19T08:00:00.000Z")).subscription("now", SessionMessage.Ticked({ now }))
      expect(asks(s)).toEqual([])
      s.expect(heading("Truth tables")).toExist()
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("asks for nothing when it isn't due any more, as from an old link", () =>
    Effect.gen(function* () {
      for (const dueAt of ["2026-12-24T08:00:00.000Z", null]) {
        const s = yield* opened(dueAt)
        expect(asks(s)).toEqual([])
        s.expect(what).toHaveValue("")
      }
    }).pipe(Effect.provide(TestHost.layer()))
  )

  it.effect("leaves the words in the box when our tutor can't be reached", () =>
    Effect.gen(function* () {
      const s = yield* opened("2026-12-19T08:00:00.000Z")
      s.fail(RunTurn, new TurnLost({ status: 401 }))
      s.expect(what).toHaveValue(message)
    }).pipe(Effect.provide(TestHost.layer()))
  )
})
