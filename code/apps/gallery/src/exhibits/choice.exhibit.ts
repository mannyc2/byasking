import * as Ios from "@tutor/design-system/native"
import { ChoiceGroup } from "@tutor/design-system/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

type Visibility = "private" | "link" | "public"

const choices = [
  { value: "private", label: "Private", detail: "Only you", icon: "lock" },
  {
    value: "link",
    label: "Link only",
    detail: "Anyone with the link can learn from it. It isn't listed.",
    icon: "link"
  },
  { value: "public", label: "Public", detail: "Listed in Browse after review", icon: "globe" }
] as const

export const choiceExhibit = defineExhibit({
  id: "choice-group",
  title: "ChoiceGroup",
  group: "Fields",
  summary:
    "One of a few, all in view, each with what picking it means. The picked one has the 2 px ink ring, and in a segmented row it's filled with ink.",
  code: ['ChoiceGroup(h, { key, label: "Who can see this course", value, choices, onPick })'],
  variants: [
    axis("layout", "Layout", { list: "List", grid: "Grid", segmented: "Segmented" }),
    axis("icons", "Icons", { without: "Words alone", with: "Each with its icon" })
  ],
  states: {
    private: ["Private", "Arrow keys move and pick on the web."],
    link: ["Link only", "A longer detail wraps and the rows keep their edges."],
    public: ["Public", "No colour says this one matters more."],
    unanswered: ["Not picked", "Nothing is picked for the learner, and the error says what to do."],
    disabled: ["Disabled", "Drawn at 45 percent."]
  },
  defaultViewport: "phone",
  ...drawn(ChoiceGroup<Sync, Visibility>, Ios.ChoiceGroup, (ctx) => ({
    key: ctx.key("visibility"),
    label: "Who can see this course",
    value: ctx.stateIn(["private", "link", "public"]) ?? null,
    layout: ctx.option("layout", ["list", "grid", "segmented"]),
    choices: choices.map(({ icon, ...choice }) => (ctx.variants["icons"] === "with" ? { ...choice, icon } : choice)),
    ...(ctx.state === "unanswered" ? { error: "Pick who can see it first." } : {}),
    disabled: ctx.state === "disabled",
    onPick: ctx.to
  }))
})
