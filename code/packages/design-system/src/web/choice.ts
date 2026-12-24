import type { Html } from "effect/ui/html"
import { Checkbox as KitCheckbox, RadioGroup, Switch as KitSwitch } from "effect/ui/kit"
import type { CheckboxOptions, ChoiceGroupOptions, SwitchOptions } from "../options/choice.ts"
import { GroupFrame } from "./field.ts"
import { glyph } from "./icon.ts"

/** One of a few, on the kit RadioGroup: arrow keys move and pick. */
export const ChoiceGroup = <M, V extends string>(h: Html.H<M>, o: ChoiceGroupOptions<M, V>) => {
  const segmented = o.layout === "segmented"
  return GroupFrame(h, o, (field) =>
    RadioGroup(h, {
      key: `${o.key}:choices`,
      props: {
        value: o.value,
        items: o.choices.map(({ disabled, value }) => ({ value, disabled })),
        disabled: o.disabled ?? false,
        invalid: o.error !== undefined
      },
      onEmit: {
        Picked: ({ value }) => {
          const picked = o.choices.find((choice) => choice.value === value)
          return picked === undefined ? undefined : o.onPick(picked.value)
        }
      },
      view: (group) =>
        group.root(field.group(h.div.class("p-choices").attr("data-layout", o.layout))).children(
          o.choices.map((choice) =>
            group
              .radio({
                element: field.member(
                  h.button
                    .class("p-choice")
                    .key(choice.value)
                    .attr("data-icon", choice.icon === undefined ? undefined : "")
                ),
                value: choice.value
              })
              .children(
                choice.icon !== undefined && glyph(h, choice.icon),
                h.span.class("p-choice-label").children(choice.label),
                !segmented && choice.detail !== undefined && h.span.class("p-choice-detail").children(choice.detail)
              )
          )
        )
    })
  )
}

const words = <M>(h: Html.H<M>, o: SwitchOptions<M>) =>
  h.span
    .class("p-toggle-words")
    .children(
      h.span.class("p-toggle-label").children(o.label),
      o.detail !== undefined && h.span.class("p-toggle-detail").children(o.detail)
    )

/** On or off at once. The whole row presses it. */
export const Switch = <M>(h: Html.H<M>, o: SwitchOptions<M>) =>
  KitSwitch(h, {
    props: { checked: o.checked, disabled: o.disabled ?? false },
    onToggle: ({ checked }) => o.onToggle(checked),
    view: (parts) =>
      h.label
        .class("p-toggle")
        .attr("data-end", "")
        .children(
          words(h, o),
          parts.root(h.button.class("p-switch")).children(parts.thumb(h.span.class("p-switch-thumb")))
        )
  })

/** Agreeing to something that is saved with the rest of a form. */
export const Checkbox = <M>(h: Html.H<M>, o: CheckboxOptions<M>) =>
  KitCheckbox(h, {
    key: o.key,
    props: { checked: o.checked, disabled: o.disabled ?? false },
    onEmit: { Toggled: ({ checked }) => o.onToggle(checked) },
    view: (checkbox) =>
      h.label
        .class("p-toggle")
        .children(
          checkbox.root(h.button.class("p-checkbox")).children(checkbox.indicator(h.span)?.children(glyph(h, "check"))),
          words(h, o)
        )
  })
