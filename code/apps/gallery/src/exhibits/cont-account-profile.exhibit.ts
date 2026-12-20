/** Three settings tabs about you: your name and days, the reminder, and how the page looks and moves. */
import type { AppearanceOptions, NudgesOptions, ProfileOptions, ProfileState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { Appearance, Nudges, Profile } from "@tutor/ui/account/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { axis, EMAIL, pick, surfaces, to, variantOf } from "./cont-account-shared.exhibit.ts"

const profileStates: Record<string, ProfileState> = {
  saving: { _tag: "Saving" },
  saved: { _tag: "Saved" },
  failed: { _tag: "Failed", message: "That didn't save. Your name is as it was." }
}

const profile = <M>(ctx: RenderContext<M>): ProfileOptions<M> => ({
  key: `profile:${ctx.instance}:${ctx.state}`,
  state: profileStates[ctx.state] ?? { _tag: "Idle" },
  name: ctx.state === "blank" ? "" : "Ada",
  email: EMAIL,
  timeZone: "Europe/Athens",
  zones: ["Europe/London", "America/New_York", "Asia/Tokyo"],
  onName: (name) => to(ctx, name.trim() === "" ? "blank" : "idle"),
  onSave: to(ctx, "saving"),
  onTimeZone: () => ctx.onSync({})
})

export const contAccountProfileExhibit = defineExhibit({
  id: "cont-account-profile",
  title: "Profile",
  group: "Components",
  kind: "component",
  summary:
    "What the tutor calls you, the address you sign in with, and the time zone your days follow, stated and easy to change.",
  code: ["Profile(h, { key, state, name, email, timeZone, zones, onName, onSave, onTimeZone })"],
  variants: [],
  states: [
    { id: "idle", label: "As saved", description: "The name, the address and the zone it guessed." },
    { id: "blank", label: "No name", description: "Says to type one, and Save waits." },
    { id: "saving", label: "Saving", description: "The field rests while the name saves." },
    { id: "saved", label: "Saved", description: "Says so, quietly." },
    { id: "failed", label: "Failed", description: "What went wrong, under the field." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Profile(h, profile(ctx)),
  renderNative: (h, ctx) => IosAccount.Profile(h, profile(ctx))
})

const nudges = <M>(ctx: RenderContext<M>): NudgesOptions<M> => ({
  key: `nudges:${ctx.instance}`,
  enabled: ctx.state !== "off",
  at: ctx.state === "typo" ? "25:00" : "08:30",
  channel: variantOf(ctx, "channel", ["email", "push"], "email"),
  onToggle: (enabled) => to(ctx, enabled ? "on" : "off"),
  onTime: (at) => to(ctx, at === "25:00" ? "typo" : "on"),
  onChannel: (channel) => pick(ctx, "channel", channel)
})

export const contAccountNudgesExhibit = defineExhibit({
  id: "cont-account-nudges",
  title: "Nudges",
  group: "Components",
  kind: "component",
  summary:
    "One reminder on a day when reviews are due, at a time you pick, by mail or on your phone. Off is one switch away.",
  code: ["Nudges(h, { key, enabled, at, channel, onToggle, onTime, onChannel })"],
  variants: [
    axis("channel", "How", [
      ["email", "Email"],
      ["push", "Notification"]
    ])
  ],
  states: [
    { id: "on", label: "On", description: "When, and how." },
    { id: "off", label: "Off", description: "The switch alone." },
    { id: "typo", label: "Not a time", description: "Where a time is typed, what's wrong with it." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Nudges(h, nudges(ctx)),
  renderNative: (h, ctx) => IosAccount.Nudges(h, nudges(ctx))
})

const paces: Record<string, number> = { slow: 150, usual: 250, fast: 400 }

const appearance = <M>(ctx: RenderContext<M>): AppearanceOptions<M> => ({
  key: `appearance:${ctx.instance}:${ctx.state}`,
  theme: variantOf(ctx, "theme", ["light", "dark", "system"], "light"),
  wpm: paces[ctx.state] ?? 250,
  motion: variantOf(ctx, "motion", ["device", "reduce", "full"], "device"),
  onTheme: (theme) => pick(ctx, "theme", theme),
  onPace: (wpm) => to(ctx, wpm < 250 ? "slow" : wpm > 250 ? "fast" : "usual"),
  onMotion: (motion) => pick(ctx, "motion", motion)
})

export const contAccountAppearanceExhibit = defineExhibit({
  id: "cont-account-appearance",
  title: "Appearance",
  group: "Components",
  kind: "component",
  summary: "Light or dark, how fast the words come in, with a line to try it on, and whether things move.",
  code: ["Appearance(h, { key, theme, wpm, motion, onTheme, onPace, onMotion })"],
  variants: [
    axis("theme", "Theme", [
      ["light", "Light"],
      ["dark", "Dark"],
      ["system", "Like the device"]
    ]),
    axis("motion", "Reduced motion", [
      ["device", "Follows the device"],
      ["reduce", "Always on"],
      ["full", "Always off"]
    ])
  ],
  states: [
    { id: "usual", label: "Usual pace", description: "250 words a minute, about reading speed." },
    { id: "slow", label: "Slower", description: "The slowest pace." },
    { id: "fast", label: "Faster", description: "The fastest pace." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => Appearance(h, appearance(ctx)),
  renderNative: (h, ctx) => IosAccount.Appearance(h, appearance(ctx))
})
