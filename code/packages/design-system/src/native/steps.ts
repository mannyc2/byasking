import type { Native } from "@effect/ui-native"
import { type Step, type StepListOptions, stepWords } from "../options/steps.ts"
import { space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { glyph } from "./icon.ts"
import { Text } from "./text.ts"
import { color } from "./theme.ts"

const inInk = (step: Step<unknown>) => step.state === "current" || step.state === "failed"

const mark = <M>(h: Native.Tags<M>, step: Step<M>, index: number) =>
  h.view
    .prop("accessibilityElementsHidden", true)
    .style({ width: 24, height: 24, alignItems: "center", justifyContent: "center" })
    .children(
      step.state === "done"
        ? glyph(h, "check", color.textMuted, "small")
        : step.state === "failed"
          ? glyph(h, "notice", color.text, "small")
          : Text(h, { role: "small", tone: inInk(step) ? "default" : "muted", numeric: true })
              .style({ fontWeight: inInk(step) ? "700" : "400" })
              .children(String(index + 1))
    )

/** Steps in order: a check when done, its number until then, and words for what went wrong. */
export const StepList = <M>(h: Native.Tags<M>, o: StepListOptions<M>) =>
  h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style({ gap: space[4] })
    .children(
      o.steps.map((step, i) =>
        h.view
          .key(`${i}:${step.label}`)
          .prop("role", "listitem")
          .style({ flexDirection: "row", gap: space[3] })
          .children(
            mark(h, step, i),
            h.view.style({ flexShrink: 1, alignItems: "flex-start", gap: space[2] }).children(
              Text(h, { tone: inInk(step) ? "default" : "muted" })
                .style({ fontWeight: step.state === "current" ? "500" : "400" })
                .prop("accessibilityLabel", `${step.label}, ${stepWords[step.state]}`)
                .children(step.label),
              step.detail !== undefined &&
                Text(h, { role: "small", tone: inInk(step) ? "default" : "muted" }).children(step.detail),
              step.state === "failed" &&
                step.onRetry !== undefined &&
                Pressable(h, { label: "Try again", size: "small", onPress: step.onRetry })
            )
          )
      )
    )
