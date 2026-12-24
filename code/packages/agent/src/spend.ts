/**
 * A turn's spending, and what the page hears of it. Every call of the turn goes through one meter, and when the month's
 * budget passes 80% or runs out the turn says so once, next to what the tutor was saying.
 */
import { DateTime, Effect, Option, Ref, Stream } from "effect"
import { periodAt, type SpendSnapshot } from "@tutor/billing/schema"
import type { BudgetExhausted } from "./errors.ts"
import type { AgentStreamEvent, SpendLevel } from "@tutor/core/hosted/events"
import type { ModelGrant } from "./modelAccess.ts"
import type { UsageMeterShape } from "./usage.ts"

export interface TurnSpend {
  readonly meter: UsageMeterShape
  /** What the page should hear about the budget now: nothing while there is plenty left. */
  readonly notice: Effect.Effect<ReadonlyArray<AgentStreamEvent>>
}

const levelOf = (spend: SpendSnapshot): Option.Option<SpendLevel> =>
  spend.exhausted ? Option.some("exhausted") : spend.warningAt80 ? Option.some("warning") : Option.none()

const noticeAt = (level: SpendLevel, percentUsed: number) =>
  Effect.map(DateTime.now, (now): AgentStreamEvent => ({
    _tag: "SpendNotice",
    level,
    percentUsed: Math.min(100, percentUsed),
    resetsAt: periodAt(now).endsAt
  }))

/** Counts one turn's calls against whoever its grant says is paying. */
export const turnSpend = (grant: ModelGrant): Effect.Effect<TurnSpend> =>
  Effect.map(Ref.make(Option.none<SpendSnapshot>()), (standing) => {
    const { record } = grant
    return {
      meter: {
        charge: grant.charge,
        record: (source, tokens) => {
          if (record !== undefined) {
            return Effect.flatMap(record(source, tokens), (spend) => Ref.set(standing, Option.some(spend)))
          }
          // A gate that counts tokens alone counts the tutor's own.
          return source === "chat" ? grant.recordUsage(tokens.input + tokens.output) : Effect.void
        }
      },
      notice: Effect.flatMap(Ref.get(standing), (spend) =>
        Option.match(
          Option.flatMap(spend, (now) => Option.map(levelOf(now), (level) => noticeAt(level, now.percentUsed))),
          { onNone: () => Effect.succeed([]), onSome: Effect.map((event) => [event]) }
        )
      )
    }
  })

/** The notice for a turn the budget stopped. */
export const exhaustedNotice = (refusal: BudgetExhausted): Effect.Effect<AgentStreamEvent> =>
  refusal.resetsAt === undefined
    ? noticeAt("exhausted", 100)
    : Effect.succeed({ _tag: "SpendNotice", level: "exhausted", percentUsed: 100, resetsAt: refusal.resetsAt })

const rank = (level: SpendLevel) => (level === "exhausted" ? 2 : 1)

/** Each level at most once in a turn, and no warning after the budget has run out. */
export const oncePerLevel = <E, R>(
  events: Stream.Stream<AgentStreamEvent, E, R>
): Stream.Stream<AgentStreamEvent, E, R> =>
  Stream.mapAccum(
    events,
    () => 0,
    (told, event): readonly [number, ReadonlyArray<AgentStreamEvent>] => {
      if (event._tag !== "SpendNotice") return [told, [event]]
      const level = rank(event.level)
      return level > told ? [level, [event]] : [told, []]
    }
  )
