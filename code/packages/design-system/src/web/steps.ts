import type { Html } from "effect/ui/html"
import { type Step, type StepListOptions, stepWords } from "../options/steps.ts"
import { Pressable } from "./action.ts"
import { glyph } from "./icon.ts"

const mark = <M>(h: Html.H<M>, step: Step<M>, index: number) =>
  h.span
    .class("p-step-mark")
    .attr("aria-hidden", "true")
    .children(
      step.state === "done" ? glyph(h, "check") : step.state === "failed" ? glyph(h, "notice") : String(index + 1)
    )

/** Steps in order: a check when done, its number until then, and words for what went wrong. */
export const StepList = <M>(h: Html.H<M>, o: StepListOptions<M>) =>
  h.ol
    .class("p-steps")
    .attr("aria-label", o.label)
    .children(
      o.steps.map((step, i) =>
        h.li
          .class("p-step")
          .key(`${i}:${step.label}`)
          .attr("data-state", step.state)
          .attr("aria-current", step.state === "current" ? "step" : undefined)
          .children(
            mark(h, step, i),
            h.div
              .class("p-step-words")
              .children(
                h.span
                  .class("p-step-label")
                  .children(step.label, h.span.class("p-sr").children(`, ${stepWords[step.state]}`)),
                step.detail !== undefined && h.span.class("p-step-detail").children(step.detail),
                step.state === "failed" &&
                  step.onRetry !== undefined &&
                  Pressable(h, { label: "Try again", size: "small", onPress: step.onRetry })
              )
          )
      )
    )
