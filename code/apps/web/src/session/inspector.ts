/**
 * The panel beside the stage on a wide window: the beats so far, each one a way back to it, and the passages the beat
 * on the stage quotes, set out in full so they can be read beside the picture.
 */
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Icon, Row, Span, stack, Tabs, Text } from "@tutor/design-system/web"
import { NOT_SHARED, quoted } from "@tutor/ui/logic"
import { InspectorTab, SessionMessage as Message, type SessionModel } from "./definition.ts"
import type { Showing } from "./showing.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

interface BeatLine {
  readonly title: string
  /** Its first words, under the title. */
  readonly detail: string
}

/** A beat's first sentence, as the tutor said it. */
const firstWords = (text: string) => text.trim().split(/(?<=[.?!])\s/u)[0] ?? ""

/** Each beat so far, by its title. Our own tutor's turns have none unless they showed a stored beat, so they go by what was asked. */
export const beatLines = (model: SessionModel, { live }: Showing): ReadonlyArray<BeatLine> =>
  model.teacher === "here"
    ? model.hosted.turns.map(({ picture, typed, words }, i) => ({
        title: picture?._tag === "Stored" ? picture.title : typed.trim() === "" ? `Turn ${i + 1}` : typed.trim(),
        detail: firstWords(words)
      }))
    : live.stage.beats.map(({ captions, title }) => ({
        title,
        detail: firstWords(captions[0]?.text ?? "")
      }))

/** The beats in order. The one on the stage is marked; pressing any other puts it back there. */
const Beats = (h: H, model: SessionModel, shown: Showing): Content =>
  h.ol
    .class("w-insp-beats")
    .attr("aria-label", "Beats so far")
    .children(
      beatLines(model, shown).map(({ detail, title }, i) =>
        h.li.key(`beat-${i}`).children(
          h.button
            .class("w-insp-beat")
            .attrs({
              type: "button",
              "aria-current": i === shown.index ? "step" : undefined
            })
            .on("click", Message.WentTo({ index: i }))
            .children(
              h.span
                .class("w-insp-step")
                .attr("aria-hidden", "true")
                .children(String(i + 1)),
              stack(h.span.class("w-insp-words"), { gap: 0 }).children(
                Span(h, { role: "label" }).children(title),
                detail !== "" && Span(h, { role: "small", tone: "quiet" }).class("w-insp-detail").children(detail),
                i === shown.count - 1 &&
                  i !== shown.index &&
                  Span(h, { role: "small", tone: "muted" }).children("The latest")
              )
            )
        )
      )
    )

/** What the beat on the stage quotes, each passage in full under where it's from. */
const Sources = (h: H, { on }: Showing): Content => {
  const citations = on.source?.citations ?? []
  if (citations.length === 0) return Text(h, { tone: "quiet" }).children("This beat doesn't quote a source.")
  return h.ul.class("w-insp-sources").children(
    citations.map(({ label, passage, title }, i) =>
      stack(h.li, { gap: 2 })
        .key(`source-${i}`)
        .children(
          Row(h, { gap: 2, align: "baseline", wrap: true }).children(
            Span(h, { role: "label" }).children(title),
            !title.includes(label) && Span(h, { role: "small", tone: "muted" }).children(label)
          ),
          passage === undefined
            ? Row(h, { gap: 2, align: "start" }).children(
                Icon(h, { name: "lock" }),
                Text(h, { role: "small", tone: "quiet" }).children(NOT_SHARED)
              )
            : stack(h.figure.class("c-quote"), { gap: 1 }).children(
                h.blockquote.children(Text(h, { role: "reading" }).children(quoted(passage)))
              )
        )
    )
  )
}

/** The panel's tabs over the one picked. */
export const Inspector = (h: H, model: SessionModel, shown: Showing): Content =>
  Tabs<M, InspectorTab>(
    h,
    {
      key: "inspector",
      label: "Panel",
      value: model.inspectorTab,
      tabs: [
        { value: "beats", label: "Beats", icon: "list", count: shown.count },
        {
          value: "source",
          label: "Source",
          icon: "quote",
          count: shown.on.source?.citations.length ?? 0
        }
      ],
      onPick: (tab) => Message.PickedInspectorTab({ tab })
    },
    model.inspectorTab === "beats" ? Beats(h, model, shown) : Sources(h, shown)
  )
