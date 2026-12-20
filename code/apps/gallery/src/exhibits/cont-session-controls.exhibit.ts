/** The session's top line and its menu, and the keys that work in it. */
import type { Shortcut } from "@tutor/design-system/options"
import type { CitationOptions } from "@tutor/ui/logic"
import type { KeyHintsOptions, SessionBarOptions, SteerMenuOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { KeyHints, SessionBar, SteerMenu } from "@tutor/ui/session-stage/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { SESSION_SURFACES } from "./cont-session-samples.exhibit.ts"

/** The steer menu, whose state is the exhibit's `steer` variant. */
export const steerSample = <M>(ctx: RenderContext<M>): SteerMenuOptions<M> => {
  const show = (open: boolean) => ctx.onSync({ variants: { ...ctx.variants, steer: open ? "open" : "closed" } })
  return {
    key: `steer:${ctx.instance}`,
    open: variantValue(ctx.variants, "steer", "closed") === "open",
    onEmit: (event) => show(event._tag === "ToggledSteer" && event.open)
  }
}

export const sourceSample = <M>(ctx: RenderContext<M>): CitationOptions<M> => ({
  key: `source:${ctx.instance}`,
  label: "Meno 80d",
  title: "Meno 80d",
  passage: "And how will you inquire, Socrates, into that which you do not know?",
  open: variantValue(ctx.variants, "source", "closed") === "open",
  onToggle: (open) => ctx.onSync({ variants: { ...ctx.variants, source: open ? "open" : "closed" } })
})

export const steerAxis = {
  key: "steer",
  label: "Steer menu",
  defaultValue: "closed",
  options: [
    { value: "closed", label: "Closed" },
    { value: "open", label: "Open" }
  ]
}

const barSample = <M>(ctx: RenderContext<M>): SessionBarOptions<M> => {
  const inline = ctx.surface === "mcp-inline"
  return {
    title: ctx.state === "long-title" ? "What Meno means when he says that nobody can inquire" : "Meno's paradox",
    source: ctx.state === "no-source" ? undefined : sourceSample(ctx),
    steer: ctx.state === "final-check" ? undefined : steerSample(ctx),
    ...(inline ? { fullscreenHref: "/sessions/meno" } : { onEnd: ctx.onSync({}) })
  }
}

export const sessionBarExhibit = defineExhibit({
  id: "session-bar",
  title: "Session bar",
  group: "Session",
  kind: "component",
  summary: "What the session is about, where that's from, and the ways to steer it or leave.",
  code: ['SessionBar(h, { title: "Meno\'s paradox", source, steer, onEnd })'],
  variants: [steerAxis, { ...steerAxis, key: "source", label: "Source" }],
  states: [
    { id: "default", label: "Default", description: "In a chat, a link to the whole page takes End's place." },
    { id: "no-source", label: "No source", description: "A course made without one." },
    { id: "final-check", label: "Final check", description: "The tutor can't be steered here." },
    { id: "long-title", label: "Long title", description: "It wraps, and the controls keep their place." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => SessionBar(h, barSample(ctx)),
  renderNative: (h, ctx) => Ios.SessionBar(h, barSample(ctx))
})

const steerState = <M>(ctx: RenderContext<M>): SteerMenuOptions<M> => ({
  key: `steer:${ctx.instance}`,
  open: ctx.state === "open",
  onEmit: (event) => ctx.onSync({ state: event._tag === "ToggledSteer" && event.open ? "open" : "closed" })
})

export const steerMenuExhibit = defineExhibit({
  id: "steer-menu",
  title: "Steer menu",
  group: "Session",
  kind: "component",
  summary: "Harder, easier, or just the answer, without writing to the tutor.",
  code: ['SteerMenu(h, { key: "steer", open, onEmit: GotSteer })'],
  variants: [],
  states: [
    { id: "closed", label: "Closed", description: "One button, at the end of the session bar." },
    { id: "open", label: "Open", description: "The three ways. Picking one closes it." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "mcp",
  renderWeb: (h, ctx) => SteerMenu(h, steerState(ctx)),
  renderNative: (h, ctx) => Ios.SteerMenu(h, steerState(ctx))
})

export const sessionKeys: ReadonlyArray<Pick<Shortcut<unknown>, "key" | "mod" | "label">> = [
  { key: " ", label: "Pause" },
  { key: "ArrowLeft", label: "Earlier beat" },
  { key: "ArrowRight", label: "Later beat" },
  { key: "Enter", mod: true, label: "Send" },
  { key: "?", label: "All keys" }
]

const keysSample = <M>(ctx: RenderContext<M>): KeyHintsOptions<M> => {
  const shared = { keys: sessionKeys, mac: variantValue(ctx.variants, "keyboard", "mac") === "mac" }
  return ctx.state === "sheet"
    ? { ...shared, form: "sheet", key: `keys:${ctx.instance}`, open: true, onClose: ctx.onSync({ state: "inline" }) }
    : { ...shared, form: "inline" }
}

export const keyHintsExhibit = defineExhibit({
  id: "key-hints",
  title: "Key hints",
  group: "Session",
  kind: "component",
  summary: "The keys that work here, from the same table that binds them.",
  code: ['KeyHints(h, { form: "inline", keys: sessionKeys })'],
  variants: [
    {
      key: "keyboard",
      label: "Keyboard",
      defaultValue: "mac",
      options: [
        { value: "mac", label: "Mac" },
        { value: "other", label: "Other" }
      ]
    }
  ],
  states: [
    { id: "inline", label: "Inline", description: "A quiet line under the stage." },
    { id: "sheet", label: "Sheet", description: "The same list, opened with ?." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) => KeyHints(h, keysSample(ctx)),
  renderNative: (h, ctx) => Ios.KeyHints(h, keysSample(ctx))
})
