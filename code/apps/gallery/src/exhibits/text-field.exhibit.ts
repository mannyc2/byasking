import * as Ios from "@tutor/design-system/native"
import type { TextFieldOptions, TextKind } from "@tutor/design-system/options"
import { AskBar, Node, Stack, TextField } from "@tutor/design-system/web"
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
  title: "TextField and AskBar",
  group: "Fields",
  kind: "primitive",
  summary:
    "A label that's always there, with help or what went wrong underneath in words. AskBar only waits for an answer.",
  code: [
    'TextField(h, { key: "reason", label: "Your reason", value, onUpdate })',
    'AskBar(h, { label: "Your answer", value, placeholder, onUpdate, onSubmit })'
  ],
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
    { id: "empty", label: "Empty", description: "Waiting for input; Send remains plain." },
    { id: "typing", label: "Typing", description: "Draft entered; Send turns ink primary." },
    { id: "submitted", label: "Sent", description: "Answer joined the stage as an own node." },
    { id: "error", label: "Wrong", description: "What's wrong and how to fix it. The edge turns ink, not red." },
    { id: "disabled", label: "Disabled", description: "Drawn at 45 percent, and it can't be typed in." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => {
    const draft = ctx.state === "typing" ? answer : ""
    return Stack(h, { gap: 5 }).children(
      TextField(h, field(ctx)),
      AskBar(h, {
        label: "Your answer",
        value: draft,
        placeholder: "Press a premise, or type your answer",
        onUpdate: (value) => ctx.onSync({ state: value.trim() === "" ? "empty" : "typing" }),
        onSubmit: ctx.onSync({ state: "submitted" })
      }),
      ctx.state === "submitted" && Node(h, { label: answer, signal: { state: "own" } })
    )
  },
  renderTerminal: (h, ctx) => {
    const draft = ctx.state === "typing" ? answer : ""
    return h.div
      .class("g-tui-body")
      .children(
        ctx.state === "submitted" && h.div.class("g-tui-line g-tui-own").children(`own  ${answer}`),
        h.div.class("g-tui-line g-tui-muted").children("Your answer"),
        h.div
          .class("g-tui-prompt")
          .children(
            h.span.class("g-tui-bold").children("> "),
            h.span.children(draft === "" ? "Press a premise, or type your answer" : draft),
            h.span.class("g-tui-cursor").children(" ")
          ),
        h.div
          .class("g-tui-footer")
          .children(draft === "" ? "type to answer   :harder   esc back" : "enter send   esc clear")
      )
  },
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 4 }).children(
      Ios.TextField(h, field(ctx)),
      ctx.state === "submitted" && Ios.Node(h, { label: answer, signal: { state: "own" } })
    )
})
