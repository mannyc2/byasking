/** Three settings tabs about you: your name and time zone, notifications, and how the page looks and moves. */
import type { ProfileState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { Appearance, Nudges, Profile } from "@tutor/ui/account/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { EMAIL } from "./samples.ts"

const profileStates: Record<string, ProfileState> = {
  saving: { _tag: "Saving" },
  saved: { _tag: "Saved" },
  failed: { _tag: "Failed", message: "That didn't save. Your name is as it was." }
}

export const contAccountProfileExhibit = defineExhibit({
  id: "cont-account-profile",
  title: "Profile",
  group: "Components",
  summary: "What the tutor calls you, the address you sign in with, and your time zone, in one form.",
  code: ["Profile(h, { key, state, name, email, timeZone, zones, deviceZone, onName, onSave, onTimeZone })"],
  states: {
    idle: ["As saved", "The name, the address and the time zone."],
    moved: ["Away", "The device is in another time zone, so the field names it."],
    blank: ["No name", "Says to type one, and Save waits."],
    saving: ["Saving", "The field rests while the name saves."],
    saved: ["Saved", "Says so, quietly."],
    failed: ["Failed", "What went wrong, under the field."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(Profile<Sync>, IosAccount.Profile, (ctx) => ({
    key: `profile:${ctx.instance}:${ctx.state}`,
    state: profileStates[ctx.state] ?? { _tag: "Idle" },
    name: ctx.state === "blank" ? "" : "Ada",
    email: EMAIL,
    timeZone: ctx.state === "moved" ? "America/New_York" : "Europe/Athens",
    deviceZone: "Europe/Athens",
    zones: ["Europe/London", "America/New_York", "Asia/Tokyo"],
    onName: (name) => ctx.to(name.trim() === "" ? "blank" : "idle"),
    onSave: ctx.to("saving"),
    onTimeZone: () => ctx.stay
  }))
})

export const contAccountNudgesExhibit = defineExhibit({
  id: "cont-account-nudges",
  title: "Notifications",
  group: "Components",
  summary: "One reminder on a day when reviews are due, at a time you pick, by mail or on your phone.",
  code: ["Nudges(h, { key, enabled, at, channel: { value, onPick }, onToggle, onTime })"],
  variants: [axis("channel", "How", { email: "Email", push: "Notification" })],
  states: {
    on: ["On", "When, and how."],
    off: ["Off", "The switch alone."],
    typo: ["Not a time", "Where a time is typed, what's wrong with it."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(Nudges<Sync>, IosAccount.Nudges, (ctx) => ({
    key: ctx.key("nudges"),
    enabled: ctx.state !== "off",
    at: ctx.state === "typo" ? "25:00" : "08:30",
    channel: {
      value: ctx.option("channel", ["email", "push"]),
      onPick: (channel) => ctx.pick("channel", channel)
    },
    onToggle: (enabled) => ctx.to(enabled ? "on" : "off"),
    onTime: (at) => ctx.to(at === "25:00" ? "typo" : "on")
  }))
})

export const contAccountAppearanceExhibit = defineExhibit({
  id: "cont-account-appearance",
  title: "Appearance",
  group: "Components",
  summary: "Light or dark, and whether things move, a segment for each choice.",
  code: ["Appearance(h, { key, theme, motion, onTheme, onMotion })"],
  variants: [
    axis("theme", "Theme", { light: "Light", dark: "Dark", system: "Auto" }),
    axis("motion", "Motion", { full: "Full", reduce: "Reduced", device: "Auto" })
  ],
  states: {
    default: ["As kept", "Both choices, with what each is set to."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(Appearance<Sync>, IosAccount.Appearance, (ctx) => ({
    key: `appearance:${ctx.instance}:${ctx.state}`,
    theme: ctx.option("theme", ["light", "dark", "system"]),
    motion: ctx.option("motion", ["device", "reduce", "full"]),
    onTheme: (theme) => ctx.pick("theme", theme),
    onMotion: (motion) => ctx.pick("motion", motion)
  }))
})
