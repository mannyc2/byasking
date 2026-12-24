import type { Signal } from "@tutor/design-system/options"
import type { Kit, LinkKit } from "../kit/kit.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import {
  type Misconception,
  misconceptionMenu,
  MISCONCEPTIONS_EMPTY,
  misconceptionSignal,
  type MisconceptionsOptions,
  misconceptionsSummary,
  misconceptionStatus,
  SEEN_LABEL
} from "./misconceptions.logic.ts"

const marked = <M>(Ui: Kit<M>, mark: Signal | undefined, words: string) =>
  mark === undefined ? words : Ui.Mark(mark).children(words)

/** The web says it in a badge, and the others in the signal's own form. */
const Status = <M>(Ui: Kit<M>, status: Misconception["status"]) => {
  const label = misconceptionStatus(status)
  const resolved = status === "resolved"
  if (Ui.surface === "web") return Ui.Badge({ label, ...(resolved ? { tone: "done" } : { icon: "replay" }) })
  return Ui.Row({ gap: 1 }).children(
    resolved && Ui.Icon({ name: "check", role: "small" }),
    Ui.Text({ role: "small" }).children(marked(Ui, misconceptionSignal(status).status, label))
  )
}

const Item = <M>(Ui: Kit<M>, o: MisconceptionsOptions<M>, item: Misconception) => {
  const web = Ui.surface === "web"
  return Ui.look(Ui.Stack({ gap: 2 }), { web: "c-misconception" }).children(
    Ui.Text({ tone: item.status === "open" ? "default" : "quiet" }).children(
      marked(Ui, misconceptionSignal(item.status).text, item.text)
    ),
    Ui.Row({ gap: web ? 3 : 4, wrap: true }).children(
      Status(Ui, item.status),
      Ui.Row({ gap: 1, align: web ? "baseline" : "center" }).children(
        Ui.Span({ role: "small", tone: "muted" }).children("Last seen"),
        Ui.Time({ at: item.lastSeen, now: o.now, role: "small", tone: "muted" })
      )
    ),
    item.seen.length > 0 &&
      Ui.Disclosure(
        {
          key: `${o.key}:seen:${item.key}`,
          label: SEEN_LABEL,
          open: o.detailsOpen === item.key,
          onToggle: (open) => o.onDetails(item.key, open)
        },
        Ui.Stack({ gap: 3 }).children(
          item.seen.map(({ from, quote }) =>
            Ui.Quote({ words: quoted(quote), from, kind: "c-misconception-quote" }).key(quote)
          )
        )
      )
  )
}

/** Each idea the tutor noticed, struck through while it still comes up, with its menu and where it came up. */
export const Misconceptions = <M>(Ui: LinkKit<M>, o: MisconceptionsOptions<M>) =>
  o.items.length === 0
    ? Ui.EmptyState(MISCONCEPTIONS_EMPTY)
    : Ui.Stack({ gap: 4 }).children(
        Ui.Text({ tone: "quiet" }).children(misconceptionsSummary(o.items)),
        Ui.Rows(
          { label: o.label, kind: "c-misconceptions" },
          o.items.map((item) => ({
            key: item.key,
            content: Ui.withMenu(misconceptionMenu(o, item), Item(Ui, o, item))
          }))
        )
      )
