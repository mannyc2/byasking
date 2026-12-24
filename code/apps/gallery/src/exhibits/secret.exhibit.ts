import * as Ios from "@tutor/design-system/native"
import { CodeField, SecretField } from "@tutor/design-system/web"
import { Redacted } from "effect"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

export const secretExhibit = defineExhibit({
  id: "secret-field",
  title: "SecretField and CodeField",
  group: "Fields",
  summary: "A key is never shown back: once saved, only its ending is. A code is typed from another screen.",
  code: [
    'SecretField(h, { key, label: "Your Anthropic key", value, saved: { ending: "4f2a", onReplace }, onUpdate })',
    'CodeField(h, { key, label: "Code from the other screen", value, length: 8, onUpdate })'
  ],
  states: {
    empty: ["Empty", "A secret always starts empty, even when one is saved."],
    typing: ["Typing", "The key is masked. The code goes in as capitals."],
    saved: ["Saved", "Its ending, and a way to replace it. Nothing reveals it."],
    error: ["Refused", "The reason in plain words, and what to do."]
  },
  defaultViewport: "phone",
  ...composed(({ draw, Stack }, ctx) =>
    Stack({ gap: 6 }).children(
      draw(SecretField<Sync>, Ios.SecretField, {
        key: ctx.key("key"),
        label: "Your Anthropic key",
        value: Redacted.make(ctx.state === "empty" ? "" : "an example of a key"),
        placeholder: "Paste the key",
        hint: "It's used only for your own sessions.",
        ...(ctx.state === "saved" ? { saved: { ending: "4f2a", onReplace: ctx.to("empty") } } : {}),
        ...(ctx.state === "error"
          ? { error: "Anthropic says this key was revoked. Make a new one and paste it here." }
          : {}),
        onUpdate: (value) => ctx.to(Redacted.value(value) === "" ? "empty" : "typing")
      }),
      draw(CodeField<Sync>, Ios.CodeField, {
        key: ctx.key("code"),
        label: "Code from the other screen",
        value: ctx.state === "empty" ? "" : ctx.state === "typing" ? "WDJB" : "WDJBMJHT",
        length: 8,
        ...(ctx.state === "error" ? { error: "That code has expired. Ask for a new one on the other screen." } : {}),
        onUpdate: (value) => ctx.to(value === "" ? "empty" : "typing")
      })
    )
  )
})
