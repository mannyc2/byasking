import * as Ios from "@tutor/design-system/native"
import type { CodeFieldOptions, SecretFieldOptions } from "@tutor/design-system/options"
import { CodeField, SecretField, Stack } from "@tutor/design-system/web"
import { Redacted } from "effect"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const secret = <M>(ctx: RenderContext<M>): SecretFieldOptions<M> => ({
  key: `key:${ctx.instance}`,
  label: "Your Anthropic key",
  value: Redacted.make(ctx.state === "empty" ? "" : "an example of a key"),
  placeholder: "Paste the key",
  hint: "It's used only for your own sessions.",
  ...(ctx.state === "saved" ? { saved: { ending: "4f2a", onReplace: ctx.onSync({ state: "empty" }) } } : {}),
  ...(ctx.state === "error" ? { error: "Anthropic says this key was revoked. Make a new one and paste it here." } : {}),
  onUpdate: (value) => ctx.onSync({ state: Redacted.value(value) === "" ? "empty" : "typing" })
})

const code = <M>(ctx: RenderContext<M>): CodeFieldOptions<M> => ({
  key: `code:${ctx.instance}`,
  label: "Code from the other screen",
  value: ctx.state === "empty" ? "" : ctx.state === "typing" ? "WDJB" : "WDJBMJHT",
  length: 8,
  ...(ctx.state === "error" ? { error: "That code has expired. Ask for a new one on the other screen." } : {}),
  onUpdate: (value) => ctx.onSync({ state: value === "" ? "empty" : "typing" })
})

export const secretExhibit = defineExhibit({
  id: "secret-field",
  title: "SecretField and CodeField",
  group: "Fields",
  kind: "primitive",
  summary: "A key is never shown back: once saved, only its ending is. A code is typed from another screen.",
  code: [
    'SecretField(h, { key, label: "Your Anthropic key", value, saved: { ending: "4f2a", onReplace }, onUpdate })',
    'CodeField(h, { key, label: "Code from the other screen", value, length: 8, onUpdate })'
  ],
  variants: [],
  states: [
    { id: "empty", label: "Empty", description: "A secret always starts empty, even when one is saved." },
    { id: "typing", label: "Typing", description: "The key is masked. The code goes in as capitals." },
    { id: "saved", label: "Saved", description: "Its ending, and a way to replace it. Nothing reveals it." },
    { id: "error", label: "Refused", description: "The reason in plain words, and what to do." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => Stack(h, { gap: 6 }).children(SecretField(h, secret(ctx)), CodeField(h, code(ctx))),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 6 }).children(Ios.SecretField(h, secret(ctx)), Ios.CodeField(h, code(ctx)))
})
