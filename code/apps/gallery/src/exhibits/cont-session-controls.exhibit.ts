/** The session's top line and its menu, and the keys that work in it. */
import type { Shortcut } from "@tutor/design-system/options"
import type { CitationOptions } from "@tutor/ui/logic"
import type { KeyHintsOptions, SessionBarOptions, SteerMenuOptions } from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { KeyHints, SessionBar, SteerMenu } from "@tutor/ui/session-stage/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

/** The steer menu, whose state is the exhibit's `steer` variant. */
export const steerSample = (ctx: Ctx): SteerMenuOptions<Sync> => {
  const show = (open: boolean) => ctx.pick("steer", open ? "open" : "closed")
  return {
    key: ctx.key("steer"),
    open: ctx.variants["steer"] === "open",
    onEmit: (event) => show(event._tag === "ToggledSteer" && event.open)
  }
}

export const sourceSample = (ctx: Ctx): CitationOptions<Sync> => ({
  key: ctx.key("source"),
  label: "Meno 80d",
  title: "Meno 80d",
  passage: "And how will you inquire, Socrates, into that which you do not know?",
  open: ctx.variants["source"] === "open",
  onToggle: (open) => ctx.pick("source", open ? "open" : "closed")
})

export const steerAxis = axis("steer", "Steer menu", { closed: "Closed", open: "Open" })

const barSample = (ctx: Ctx): SessionBarOptions<Sync> => {
  const inline = ctx.surface === "mcp-inline"
  const teacher = ctx.variants["teacher"] === "open"
  const show = (open: boolean) => ctx.pick("teacher", open ? "open" : "closed")
  return {
    title: ctx.state === "long-title" ? "What Meno means when he says that nobody can inquire" : "Meno's paradox",
    course: "Plato's Meno",
    ...(inline ? {} : { exit: { label: "Back to Plato's Meno", href: "/courses/meno" } }),
    steps: {
      label: "Steps of this scene",
      count: ctx.state === "first-beat" ? 1 : 5,
      current: ctx.state === "first-beat" ? 0 : 3,
      onStep: () => ctx.stay
    },
    teacher: {
      key: ctx.key("teacher"),
      teacher: "watch",
      agent: "claude_code",
      open: teacher,
      onToggle: show,
      onPick: () => show(false)
    },
    steer: ctx.state === "final-check" ? undefined : steerSample(ctx),
    ...(inline ? { fullscreenHref: "/sessions/meno" } : { onEnd: ctx.stay })
  }
}

export const sessionBarExhibit = defineExhibit({
  id: "session-bar",
  title: "Session bar",
  group: "Session",
  summary:
    "The way out, what the session is about, how far along it is, who teaches, and the ways to steer it or end it.",
  code: ['SessionBar(h, { title: "Meno\'s paradox", course: "Plato\'s Meno", exit, steps, teacher, steer, onEnd })'],
  variants: [steerAxis, axis("teacher", "Who teaches", { closed: "Closed", open: "Open" })],
  states: {
    default: ["Default", "In a chat, a link to the whole page takes End's place."],
    "first-beat": ["First beat", "One step fills the strip."],
    "final-check": ["Final check", "The tutor can't be steered here."],
    "long-title": ["Long title", "It's cut short, and the controls keep their place."]
  },
  defaultViewport: "desktop",
  ...drawn(SessionBar<Sync>, Ios.SessionBar, barSample)
})

export const steerMenuExhibit = defineExhibit({
  id: "steer-menu",
  title: "Steer menu",
  group: "Session",
  summary: "Harder, easier, or just the answer, without writing to the tutor.",
  code: ['SteerMenu(h, { key: "steer", open, onEmit: GotSteer })'],
  states: {
    closed: ["Closed", "One button, at the end of the session bar."],
    open: ["Open", "The three ways. Picking one closes it."]
  },
  defaultViewport: "mcp",
  ...drawn(SteerMenu<Sync>, Ios.SteerMenu, (ctx) => ({
    key: ctx.key("steer"),
    open: ctx.state === "open",
    onEmit: (event) => ctx.to(event._tag === "ToggledSteer" && event.open ? "open" : "closed")
  }))
})

export const sessionKeys: ReadonlyArray<Pick<Shortcut<unknown>, "key" | "mod" | "label">> = [
  { key: " ", label: "Pause" },
  { key: "ArrowLeft", label: "Earlier beat" },
  { key: "ArrowRight", label: "Later beat" },
  { key: "Enter", mod: true, label: "Send" },
  { key: "?", label: "All keys" }
]

const keysSample = (ctx: Ctx): KeyHintsOptions<Sync> => {
  const shared = { keys: sessionKeys, mac: ctx.variants["keyboard"] === "mac" }
  return ctx.state === "sheet"
    ? { ...shared, form: "sheet", key: ctx.key("keys"), open: true, onClose: ctx.to("inline") }
    : { ...shared, form: "inline" }
}

export const keyHintsExhibit = defineExhibit({
  id: "key-hints",
  title: "Key hints",
  group: "Session",
  summary: "The keys that work here, from the same table that binds them.",
  code: ['KeyHints(h, { form: "inline", keys: sessionKeys })'],
  variants: [axis("keyboard", "Keyboard", { mac: "Mac", other: "Other" })],
  states: {
    inline: ["Inline", "A quiet line under the stage."],
    sheet: ["Sheet", "The same list, opened with ?."]
  },
  defaultViewport: "desktop",
  coversPage: true,
  ...drawn(KeyHints<Sync>, Ios.KeyHints, keysSample)
})
