import * as Ios from "@tutor/design-system/native"
import type { TextFieldOptions, TextKind } from "@tutor/design-system/options"
import { TextField } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const answer = "He would defend the third premise because recognition needs a mark."

const kinds: ReadonlyArray<{ readonly value: TextKind; readonly label: string }> = [
  { value: "text", label: "Words" },
  { value: "email", label: "Email" },
  { value: "url", label: "Link" },
  { value: "search", label: "Search" }
]

const samples: Record<TextKind, { readonly label: string; readonly placeholder: string; readonly value: string }> = {
  text: { label: "Your reason", placeholder: "Explain which premise fails", value: answer },
  email: { label: "Email", placeholder: "you@example.com", value: "ada@example.com" },
  url: { label: "Link to the text", placeholder: "https://", value: "https://example.com/meno" },
  search: { label: "Find a passage", placeholder: "Recollection", value: "torpedo fish" }
}

const errors: Record<TextKind, string> = {
  text: "Say why in a few words.",
  email: "This needs an @ and a domain, like you@example.com.",
  url: "This page asks for a password. Try a link anyone can open.",
  search: "Nothing in Meno matches that."
}

const field = <M>(ctx: RenderContext<M>): TextFieldOptions<M> => {
  const kind = kinds.find(({ value }) => value === variantValue(ctx.variants, "kind", "text"))?.value ?? "text"
  const { label, placeholder, value } = samples[kind]
  const typed = ctx.state === "typing" || ctx.state === "error" || ctx.state === "disabled"
  return {
    key: `field:${ctx.instance}`,
    label,
    placeholder,
    kind,
    value: typed ? value : "",
    hideLabel: variantValue(ctx.variants, "hideLabel", "visible") === "hidden",
    multiline: kind === "text" && variantValue(ctx.variants, "lines", "one") === "many",
    ...(kind === "text" ? { hint: "One sentence is enough." } : {}),
    ...(ctx.state === "error" ? { error: errors[kind] } : {}),
    disabled: ctx.state === "disabled",
    onUpdate: (next) => ctx.onSync({ state: next.trim() === "" ? "empty" : "typing" })
  }
}

export const textFieldExhibit = defineExhibit({
  id: "text-field",
  title: "TextField",
  group: "Fields",
  kind: "primitive",
  summary: "A label that's always there, with help or what went wrong underneath in words.",
  code: ['TextField(h, { key: "reason", label: "Your reason", value, onUpdate, onSubmit })'],
  variants: [
    {
      key: "kind",
      label: "Kind",
      defaultValue: "text",
      options: kinds
    },
    {
      key: "lines",
      label: "Lines",
      defaultValue: "one",
      options: [
        { value: "one", label: "One" },
        { value: "many", label: "Grows" }
      ]
    },
    {
      key: "hideLabel",
      label: "Field label",
      defaultValue: "visible",
      options: [
        { value: "visible", label: "Visible label" },
        { value: "hidden", label: "Screen reader only" }
      ]
    }
  ],
  states: [
    { id: "empty", label: "Empty", description: "The placeholder is an example and never the label." },
    { id: "typing", label: "Typing", description: "Full ink once there are words." },
    { id: "error", label: "Wrong", description: "What's wrong and how to fix it. The edge turns ink, not red." },
    { id: "disabled", label: "Disabled", description: "Drawn at 45 percent, and it can't be typed in." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => TextField(h, field(ctx)),
  renderNative: (h, ctx) => Ios.TextField(h, field(ctx))
})
