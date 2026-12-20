import type { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, Node, Pressable, Shortcuts, Stack, Text } from "@tutor/design-system/tui"
import { type ChoiceAnswerOptions, choiceButton, choiceList, choiceNodes } from "./choice-answer.logic.ts"

/** How many answers the number keys reach. */
export const CHOICE_KEYS = 6

/** The answers, numbered: its number picks one, and so do the arrows and Enter. */
export const ChoiceAnswer = <M>(h: OpenTui.Tags<M>, o: ChoiceAnswerOptions<M>) => {
  const send = choiceButton(o)
  const list = choiceList(o)
  const nodes = choiceNodes(o)
  const inList = o.form === "list" && o.state._tag !== "Submitted"
  const picks = inList
    ? list.choices.map((choice) =>
        list.disabled === true || choice.disabled === true ? undefined : list.onPick(choice.value)
      )
    : nodes.map(({ onPress }) => onPress)
  const open = picks.some((pick) => pick !== undefined)
  const numbered = (label: string, at: number) => (open && at < CHOICE_KEYS ? `${at + 1}  ${label}` : label)
  return Stack(h, { gap: 4 })
    .key(o.key)
    .children(
      inList
        ? ChoiceGroup(h, {
            ...list,
            choices: list.choices.map((choice, at) => ({ ...choice, label: numbered(choice.label, at) }))
          })
        : Stack(h)
            .attr("aria-label", o.label)
            .children(
              o.hideLabel !== true && Text(h, { role: "label" }).children(o.label),
              nodes.map(({ value, ...node }, at) => Node(h, { ...node, label: numbered(node.label, at) }).key(value))
            ),
      send !== undefined && Pressable(h, send),
      Shortcuts(
        h,
        "numbers",
        picks.slice(0, CHOICE_KEYS).flatMap((pick, at) => {
          const label = nodes[at]?.label ?? ""
          return pick === undefined ? [] : [{ key: String(at + 1), label, onPress: pick }]
        })
      )
    )
}
