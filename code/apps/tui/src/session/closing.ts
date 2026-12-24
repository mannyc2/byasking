/** Leaving what a closed session came to, and asking for the final check. */
import { isHere } from "@tutor/client/hostedTurn"
import { agentNames } from "@tutor/ui/logic"
import { freshModel, SessionDefinition } from "./definition.ts"
import { FINAL_ASK } from "./final.ts"
import { liveNow } from "./showing.ts"
import { saying } from "./talk.ts"

/** The lesson that closed goes with it, so the course shows as it is now. */
export const done = SessionDefinition.update("PressedDone", ($) =>
  $.set({ ...freshModel, levels: $.model.levels, reached: $.model.reached })
)

/** The tutor here is asked for it. An agent of the learner's is asked from inside that agent, so this says so. */
export const askForFinal = SessionDefinition.update("PressedFinal", ($) => {
  const live = liveNow($.queries.live)
  if (live === undefined) return $.model
  const { activeAgent } = live.course
  if (!isHere(activeAgent)) {
    return $.evolve({
      notice: `Ask ${agentNames[activeAgent]} for the final check: one question on each skill, with no hints.`
    })
  }
  return $.evolve({ ...saying({ ...$.model, run: null }, live, FINAL_ASK), run: null })
})
