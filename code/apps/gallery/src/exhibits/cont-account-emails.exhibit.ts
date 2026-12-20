/** The two mails the tutor sends, drawn as a mail client shows their HTML. Plain text goes with each. */
import type { MagicLinkEmailOptions, NudgeEmailOptions, NudgeReview } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { MagicLinkEmail, NudgeEmail } from "@tutor/ui/account/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { axis, surfaces, variantOf } from "./cont-account-shared.exhibit.ts"
import { skills } from "./samples.ts"

const magicLink = <M>(ctx: RenderContext<M>): MagicLinkEmailOptions => ({
  link:
    variantOf(ctx, "link", ["https", "unsafe"], "https") === "https"
      ? "https://tutor.example/auth/verify?token=Qm9x7Lk2"
      : "ftp://tutor.example/verify"
})

export const contAccountMagicLinkEmailExhibit = defineExhibit({
  id: "cont-account-magic-link-email",
  title: "MagicLinkEmail",
  group: "Components",
  kind: "component",
  summary: "The sign-in mail: one button, the link written out for clients that hide buttons, and how long it works.",
  code: ["renderMagicLinkEmailHtml({ link })", "renderMagicLinkEmailText({ link })", "MagicLinkEmail(h, { link })"],
  variants: [
    axis("link", "Link", [
      ["https", "A web link"],
      ["unsafe", "Not a web link, so left out"]
    ])
  ],
  states: [
    { id: "sent", label: "As sent", description: "Light, whatever the reader's theme, as most clients show it." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => MagicLinkEmail(h, magicLink(ctx)),
  renderNative: (h, ctx) => IosAccount.MagicLinkEmail(h, magicLink(ctx))
})

const reviews: ReadonlyArray<NudgeReview> = [
  ...skills.map(({ key, title, detail }) => ({ key, skill: title, course: detail })),
  { key: "torpedo", skill: "The torpedo fish", course: "Plato's Meno" },
  { key: "schema", skill: "Schemas at the edge", course: "Effect 4" }
]

const nudge = <M>(ctx: RenderContext<M>): NudgeEmailOptions => {
  const many = ctx.state === "many"
  return {
    due: many ? reviews.length : 2,
    overdue: many ? 2 : 0,
    reviews: many ? reviews : reviews.slice(0, 2),
    openUrl: "https://tutor.example/today",
    unsubscribeUrl: "https://tutor.example/settings/nudges"
  }
}

export const contAccountNudgeEmailExhibit = defineExhibit({
  id: "cont-account-nudge-email",
  title: "NudgeEmail",
  group: "Components",
  kind: "component",
  summary: "The reminder: how many reviews are due, the first few by name, one button, and a way to stop them.",
  code: ["renderNudgeEmailHtml({ due, overdue, reviews, openUrl, unsubscribeUrl })", "NudgeEmail(h, { ... })"],
  variants: [],
  states: [
    { id: "few", label: "A few due", description: "Each one named." },
    { id: "many", label: "Many due", description: "The first three, then how many more, and how many are late." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => NudgeEmail(h, nudge(ctx)),
  renderNative: (h, ctx) => IosAccount.NudgeEmail(h, nudge(ctx))
})
