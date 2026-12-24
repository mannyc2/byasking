import * as Ios from "@tutor/design-system/native"
import * as Web from "@tutor/design-system/web"
import type { AuthCardOptions } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { AuthCard } from "@tutor/ui/account/web"
import * as IosUi from "@tutor/ui/native"
import * as IosStage from "@tutor/ui/session-stage/native"
import { TeacherMenu } from "@tutor/ui/session-stage/web"
import { DataList, Meta, Panel, StatusLine, Tile } from "@tutor/ui/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed, drawn } from "../core/draw.ts"

const rows = [
  { key: "meno", title: "Meno 82b to 85b", detail: "Plato's Meno" },
  { key: "elements", title: "Elements, Book I", detail: "Geometry" }
] as const

export const panelExhibit = defineExhibit({
  id: "panel",
  title: "Panel",
  group: "Components",
  summary:
    "The one container: a heading, what leads it and what acts on it, a body and a foot. Every card, sheet and side panel is this with something in it.",
  code: [
    'Panel(h, { title: "Sources" }, body, { lead: Tile(h, { icon: "note" }), actions: Pressable(h, add) })',
    'Panel(h, { title: "Sources", flush: true }, DataList(h, { label: "Sources" }, rows))'
  ],
  variants: [axis("tone", "Tone", { raised: "Raised, on the page", well: "Well, set into it", tint: "Tint" })],
  states: {
    full: ["All its parts", "A lead, a heading, actions, a body and a foot."],
    list: ["A list, flush", "The rows run to the edges and the panel clips them."],
    head: ["Only a heading", "A heading and a button, with nothing under them."],
    bare: ["No heading", "Its label names it for screen readers."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Pressable, Text }, ctx) => {
    const bare = ctx.state === "bare"
    const content =
      ctx.state === "list"
        ? draw(DataList<Sync>, IosUi.DataList, { label: "Sources" }, rows)
        : Text({ tone: "quiet" }).children(
            "Two passages this course teaches from. The tutor quotes them, and says where each quote is."
          )
    return draw(
      Panel<Sync>,
      IosUi.Panel,
      {
        ...(bare ? { label: "Sources" } : { title: "Sources", detail: "What this course teaches from" }),
        tone: ctx.option("tone", ["raised", "well", "tint"]),
        flush: ctx.state === "list"
      },
      ctx.state === "head" ? undefined : content,
      {
        ...(bare
          ? {}
          : {
              lead: draw(Tile<Sync>, IosUi.Tile, { icon: "note" }),
              actions: Pressable({ label: "Add a source", icon: "plus", size: "small", onPress: ctx.to(ctx.state) })
            }),
        ...(ctx.state === "full" ? { foot: draw(Meta<Sync>, IosUi.Meta, [{ words: "2 sources", icon: "note" }]) } : {})
      }
    )
  })
})

const card = (ctx: Ctx): AuthCardOptions =>
  ctx.state === "brand"
    ? { title: "Sign in", lead: "We'll email you a link. There's no password." }
    : { icon: "device", title: "Sign in a device", lead: "Type the code the other device shows." }

const next = (ctx: Ctx) => ({
  label: "Continue",
  emphasis: "primary" as const,
  size: "large" as const,
  onPress: ctx.to(ctx.state)
})

const terms = "By going on you agree to the terms."

const refused = { words: "That didn't go through. Try again.", silent: true } as const

export const authCardExhibit = defineExhibit({
  id: "auth-card",
  title: "AuthCard",
  group: "Components",
  summary: "The card every sign-in page is, so a learner knows from the email to the last code that it's one place.",
  code: ['AuthCard(h, { title: "Sign in", lead }, form, { foot: terms })'],
  states: {
    brand: ["With the app's mark", "How signing in opens."],
    icon: ["With an icon", "What this page is about."],
    refused: ["Refused", "What went wrong is beside the button that can try again."]
  },
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    AuthCard(
      h,
      card(ctx),
      h.div.children(
        ctx.state === "refused" && StatusLine(h, refused),
        Web.Pressable(h, next(ctx)).class("c-auth-submit")
      ),
      { foot: Web.Text(h, { role: "small", tone: "quiet" }).children(terms) }
    ),
  renderNative: (h, ctx) =>
    IosAccount.AuthCard(
      h,
      card(ctx),
      Ios.Stack(h, { gap: 3 }).children(
        ctx.state === "refused" && IosUi.StatusLine(h, refused),
        Ios.Pressable(h, next(ctx))
      ),
      { foot: Ios.Text(h, { role: "small", tone: "quiet" }).children(terms) }
    )
})

export const teacherMenuExhibit = defineExhibit({
  id: "teacher-menu",
  title: "TeacherMenu",
  group: "Session",
  summary: "Who's teaching, in the session's bar: the learner's own agent, or our tutor on this page.",
  code: ["TeacherMenu(h, { key, teacher, agent, open, onToggle, onPick })"],
  variants: [axis("teacher", "Who teaches", { watch: "Their own agent", here: "Our tutor" })],
  states: {
    closed: ["Closed", "The button is named after whoever teaches now."],
    open: ["Open", "Each choice says what picking it means."]
  },
  defaultViewport: "phone",
  coversPage: true,
  variantState: "open",
  ...drawn(TeacherMenu<Sync>, IosStage.TeacherMenu, (ctx) => ({
    key: ctx.key("teacher"),
    teacher: ctx.option("teacher", ["watch", "here"]),
    agent: "claude_code" as const,
    open: ctx.state === "open",
    onToggle: (open) => ctx.to(open ? "open" : "closed"),
    onPick: (teacher) => ctx.onSync({ state: "closed", variants: { ...ctx.variants, teacher } })
  }))
})
