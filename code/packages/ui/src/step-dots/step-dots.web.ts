import type { Html } from "effect/ui/html"
import { stepDots, type StepDotsOptions } from "./step-dots.logic.ts"

/** A strip of short bars, one per beat, that share the width. */
export const StepDots = <M>(h: Html.H<M>, o: StepDotsOptions<M>) =>
  h.ol
    .class("c-dots")
    .attr("aria-label", o.label)
    .children(
      stepDots(o).map(({ label, state }, i) =>
        h.li.key(label).children(
          h.button
            .class("c-dot")
            .attrs({
              type: "button",
              "data-step": state,
              "aria-label": label,
              title: label
            })
            .attr("aria-current", state === "current" ? "step" : undefined)
            .on("click", o.onStep(i))
        )
      )
    )
