import * as IosUi from "@tutor/ui/native"
import type { CaptionOptions } from "@tutor/ui/logic"
import { Caption } from "@tutor/ui/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"
import { beatByState } from "./session-stage.beats.ts"

const { ask, says } = beatByState("beat-5")

const captions: Record<string, ReadonlyArray<CaptionOptions>> = {
  revealing: [{ says, revealed: 9 }],
  ask: [{ says }, { says: ask === undefined ? [] : [ask], voice: "ask" }],
  earlier: [{ says, voice: "earlier" }]
}

export const captionExhibit = defineExhibit({
  id: "caption",
  title: "Caption",
  group: "Session",
  summary: "What the tutor says, under the picture it describes. Words that stand for something on the stage match it.",
  code: ['Caption(h, { says: ["It rests on ", { text: "the first premise", signal: { link: "link1" } }], revealed })'],
  states: {
    said: ["Said", "All of it is out."],
    revealing: ["Arriving", "The space is kept, so nothing moves as the words come."],
    ask: ["Asking", "The question the tutor waits on is heavier."],
    earlier: ["Earlier", "From a beat that's being shown again."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Stack }, { state }) => {
    const shown = captions[state] ?? [{ says }]
    return Stack({ gap: 2 }).children(
      shown.map((options, i) => draw(Caption<Sync>, IosUi.Caption, options).key(`caption-${i}`))
    )
  })
})
