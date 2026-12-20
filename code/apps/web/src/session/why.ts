/** Why the tutor put something on the stage, or read something into an answer, from the thing's own menu (decision 13). */
import { DateTime } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { WhyPanel } from "@tutor/ui/web"
import { partsOf } from "./beats.ts"
import { GUESS, Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import type { Showing } from "./showing.ts"

interface Reason {
  readonly claim: string
  readonly evidence: ReadonlyArray<{ readonly quote: string; readonly from: string }>
}

/** A guess is read from what the learner said about its part, so their own words are what it rests on. */
const guessReason = ({ on }: Showing): Reason | undefined => {
  const guess = on.source?.guess
  if (guess === undefined) return undefined
  const under = partsOf(on.beat.scene).find(({ id }) => id === guess.under)
  const own = on.ownNodes.filter(({ nodeId, under }) => under === guess.under || nodeId === guess.under)
  return {
    claim: under?.why ?? "It's the tutor's reading of what you said. If it's wrong, change it.",
    evidence: own.map(({ text }) => ({ quote: text, from: "You" }))
  }
}

const reasonFor = (id: string, shown: Showing): Reason | undefined => {
  if (id === GUESS) return guessReason(shown)
  const { on } = shown
  const part = partsOf(on.beat.scene).find((each) => each.id === id)
  if (part === undefined) return undefined
  return {
    claim: part.why ?? "The tutor didn't give a reason.",
    evidence: (on.source?.citations ?? []).flatMap(({ passage, title }) =>
      passage === undefined ? [] : [{ quote: passage, from: title }]
    )
  }
}

export const whyPanel = (h: Html.H<Message>, model: SessionModel, shown: Showing): View.Content<Message, never> => {
  const { now, panel } = model
  const part = panel?._tag === "Why" ? panel.part : undefined
  const reason = part === undefined ? undefined : reasonFor(part, shown)
  return WhyPanel(h, {
    key: "why",
    open: reason !== undefined,
    onClose: Message.Toggled({ panel: Panel.Why({ part: part ?? "" }), open: false }),
    content:
      reason === undefined || now === null
        ? { _tag: "Loading" }
        : { _tag: "Ready", ...reason, made: { by: shown.agent, at: shown.on.at ?? DateTime.toUtc(now), now } }
  })
}
