import * as Ios from "@tutor/design-system/native"
import type { ChoiceGroupOptions } from "@tutor/design-system/options"
import { ChoiceGroup } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const values = ["private", "link", "public"] as const
type Visibility = (typeof values)[number]

const group = <M>(ctx: RenderContext<M>): ChoiceGroupOptions<M, Visibility> => ({
  key: `visibility:${ctx.instance}`,
  label: "Who can see this course",
  value: values.find((value) => value === ctx.state) ?? null,
  layout: variantValue(ctx.variants, "layout", "list") === "segmented" ? "segmented" : "list",
  choices: [
    { value: "private", label: "Private", detail: "Only you" },
    { value: "link", label: "Link only", detail: "Anyone with the link can learn from it. It isn't listed." },
    { value: "public", label: "Public", detail: "Listed in Browse after review" }
  ],
  ...(ctx.state === "unanswered" ? { error: "Pick who can see it first." } : {}),
  disabled: ctx.state === "disabled",
  onPick: (state) => ctx.onSync({ state })
})

export const choiceExhibit = defineExhibit({
  id: "choice-group",
  title: "ChoiceGroup",
  group: "Fields",
  kind: "primitive",
  summary: "One of a few, all in view, each with what picking it means. The picked one has the 2 px ink ring.",
  code: ['ChoiceGroup(h, { key, label: "Who can see this course", value, choices, onPick })'],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "list",
      options: [
        { value: "list", label: "List" },
        { value: "segmented", label: "Segmented" }
      ]
    }
  ],
  states: [
    { id: "private", label: "Private", description: "Arrow keys move and pick on the web." },
    { id: "link", label: "Link only", description: "A longer detail wraps and the rows keep their edges." },
    { id: "public", label: "Public", description: "No colour says this one matters more." },
    {
      id: "unanswered",
      label: "Not picked",
      description: "Nothing is picked for the learner, and the error says what to do."
    },
    { id: "disabled", label: "Disabled", description: "Drawn at 45 percent." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => ChoiceGroup(h, group(ctx)),
  renderNative: (h, ctx) => Ios.ChoiceGroup(h, group(ctx))
})
