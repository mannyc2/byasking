/** The two mails the tutor sends, drawn as a mail client shows their HTML. Plain text goes with each. */
import type { NudgeEmailOptions, NudgeReview } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { MagicLinkEmail, NudgeEmail } from "@tutor/ui/account/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { skills } from "./samples.ts"

export const contAccountMagicLinkEmailExhibit = defineExhibit({
  id: "cont-account-magic-link-email",
  title: "MagicLinkEmail",
  group: "Components",
  summary: "The sign-in mail: one button, the link written out for clients that hide buttons, and how long it works.",
  code: ["renderMagicLinkEmailHtml({ link })", "renderMagicLinkEmailText({ link })", "MagicLinkEmail(h, { link })"],
  variants: [axis("link", "Link", { https: "A web link", unsafe: "Not a web link, so left out" })],
  states: {
    sent: ["As sent", "Light, whatever the reader's theme, as most clients show it."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(MagicLinkEmail<Sync>, IosAccount.MagicLinkEmail, (ctx) => ({
    link:
      ctx.option("link", ["https", "unsafe"]) === "https"
        ? "https://tutor.example/auth/verify?token=Qm9x7Lk2"
        : "ftp://tutor.example/verify"
  }))
})

const reviews: ReadonlyArray<NudgeReview> = [
  ...skills.map(({ key, title, detail }) => ({ key, skill: title, course: detail })),
  { key: "torpedo", skill: "The torpedo fish", course: "Plato's Meno" },
  { key: "schema", skill: "Schemas at the edge", course: "Effect 4" }
]

const nudge = (ctx: Ctx): NudgeEmailOptions => {
  const many = ctx.state === "many"
  return {
    due: many ? reviews.length : 2,
    overdue: many ? 2 : 0,
    reviews: many ? reviews : reviews.slice(0, 2),
    openUrl: "https://tutor.example/today",
    unsubscribeUrl: "https://tutor.example/settings?tab=notifications"
  }
}

export const contAccountNudgeEmailExhibit = defineExhibit({
  id: "cont-account-nudge-email",
  title: "NudgeEmail",
  group: "Components",
  summary: "The reminder: how many reviews are due, the first few by name, one button, and a way to stop them.",
  code: ["renderNudgeEmailHtml({ due, overdue, reviews, openUrl, unsubscribeUrl })", "NudgeEmail(h, { ... })"],
  states: {
    few: ["A few due", "Each one named."],
    many: ["Many due", "The first three, then how many more, and how many are late."]
  },
  mcp: false,
  defaultViewport: "tablet",
  ...drawn(NudgeEmail<Sync>, IosAccount.NudgeEmail, nudge)
})
