import * as Ios from "@tutor/design-system/native"
import type { TextFieldOptions, TextKind } from "@tutor/design-system/options"
import { TextField } from "@tutor/design-system/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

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

const field = (ctx: Ctx): TextFieldOptions<Sync> => {
  const kind = ctx.option("kind", ["text", "email", "url", "search"])
  const { label, placeholder, value } = samples[kind]
  const typed = ctx.state === "typing" || ctx.state === "error" || ctx.state === "disabled"
  return {
    key: ctx.key("field"),
    label,
    placeholder,
    kind,
    value: typed ? value : "",
    hideLabel: ctx.variants["hideLabel"] === "hidden",
    multiline: kind === "text" && ctx.variants["lines"] === "many",
    ...(kind === "text" ? { hint: "One sentence is enough." } : {}),
    ...(ctx.state === "error" ? { error: errors[kind] } : {}),
    disabled: ctx.state === "disabled",
    onUpdate: (next) => ctx.to(next.trim() === "" ? "empty" : "typing")
  }
}

export const textFieldExhibit = defineExhibit({
  id: "text-field",
  title: "TextField",
  group: "Fields",
  summary: "A label that's always there, with help or what went wrong underneath in words.",
  code: ['TextField(h, { key: "reason", label: "Your reason", value, onUpdate, onSubmit })'],
  variants: [
    {
      key: "kind",
      label: "Kind",
      defaultValue: "text",
      options: kinds
    },
    axis("lines", "Lines", { one: "One", many: "Grows" }),
    axis("hideLabel", "Field label", { visible: "Visible label", hidden: "Screen reader only" })
  ],
  states: {
    empty: ["Empty", "The placeholder is an example and never the label."],
    typing: ["Typing", "Full ink once there are words."],
    error: ["Wrong", "What's wrong and how to fix it. The edge turns ink, not red."],
    disabled: ["Disabled", "Drawn at 45 percent, and it can't be typed in."]
  },
  defaultViewport: "tablet",
  ...drawn(TextField<Sync>, Ios.TextField, field)
})
