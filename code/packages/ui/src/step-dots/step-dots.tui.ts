import type { OpenTui } from "@effect/ui-opentui"
import { attribute, color, Kbd, Row, Shortcuts, Text } from "@tutor/design-system/tui"
import { stepDots, type StepDotsOptions } from "./step-dots.logic.ts"

const dots = { past: "●", current: "◉", later: "○" } as const

export const STEP_KEYS = { back: "[", on: "]" } as const

/**
 * The beats so far on a line. A dot can be clicked, and [ and ] go a step back
 * and on, so the keyboard needn't stop on every one of them.
 */
export const StepDots = <M>(h: OpenTui.Tags<M>, o: StepDotsOptions<M>) => {
  const steps = stepDots(o)
  const label = steps[o.current]?.label
  const step = (key: string, words: string, to: number) =>
    to < 0 || to >= o.count ? [] : [{ key, label: words, onPress: o.onStep(to) }]
  return Row(h, { gap: 3 })
    .attr("aria-label", o.label)
    .children(
      Kbd(h, STEP_KEYS.back),
      h.box.style({ flexDirection: "row", flexShrink: 1, flexWrap: "wrap" }).children(
        steps.map(({ label: name, state }, i) =>
          h.text
            .key(name)
            .attr("aria-label", name)
            .attr("aria-current", state === "current" ? "step" : undefined)
            .style({
              fg: state === "later" ? color.textMuted : color.text,
              attributes: state === "current" ? attribute.bold : attribute.none,
              wrapMode: "none"
            })
            .on("mousedown", o.onStep(i))
            .children(i === 0 ? dots[state] : `──${dots[state]}`)
        )
      ),
      Kbd(h, STEP_KEYS.on),
      label !== undefined && Text(h, { tone: "muted", nowrap: true }).children(label),
      Shortcuts(h, "steps", [
        ...step(STEP_KEYS.back, "Step back", o.current - 1),
        ...step(STEP_KEYS.on, "Step on", o.current + 1)
      ])
    )
}
