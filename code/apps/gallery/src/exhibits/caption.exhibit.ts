import { Stack } from "@tutor/design-system/web"
import * as Ios from "@tutor/design-system/native"
import type { CaptionOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { Caption } from "@tutor/ui/web"
import { defineExhibit } from "../core/exhibit.ts"
import { beatByState } from "./session-stage.beats.ts"

const { ask, says } = beatByState("beat-5")

const captions: Record<string, ReadonlyArray<CaptionOptions>> = {
  revealing: [{ says, revealed: 9 }],
  ask: [{ says }, { says: ask === undefined ? [] : [ask], voice: "ask" }],
  earlier: [{ says, voice: "earlier" }]
}

const captionsIn = (state: string) => captions[state] ?? [{ says }]

export const captionExhibit = defineExhibit({
  id: "caption",
  title: "Caption",
  group: "Session",
  kind: "component",
  summary: "What the tutor says, under the picture it describes. Words that stand for something on the stage match it.",
  code: ['Caption(h, { says: ["It rests on ", { text: "the first premise", signal: { link: "link1" } }], revealed })'],
  variants: [],
  states: [
    { id: "said", label: "Said", description: "All of it is out." },
    { id: "revealing", label: "Arriving", description: "The space is kept, so nothing moves as the words come." },
    { id: "ask", label: "Asking", description: "The question the tutor waits on is heavier." },
    { id: "earlier", label: "Earlier", description: "From a beat that's being shown again." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 2 }).children(captionsIn(ctx.state).map((o, i) => Caption(h, o).key(`caption-${i}`))),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 2 }).children(captionsIn(ctx.state).map((o, i) => IosUi.Caption(h, o).key(`caption-${i}`)))
})
