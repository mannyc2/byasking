import type { Ctx, WebTags } from "../core/define.ts"
import {
  beatByState,
  beatIndexOf,
  CONCLUSION,
  derivePremiseSignal,
  EXAMPLES,
  PREMISES,
  SESSION_BEATS,
  toReading
} from "./session-stage.beats.ts"

/** The session as a tree of lines, for the terminal. */
export const SessionTerminal = (h: WebTags, ctx: Ctx) => {
  const step = beatIndexOf(ctx.state)
  const beat = beatByState(ctx.state)
  const reading = toReading(ctx.variants["reading"] ?? "half")
  const picked = ctx.variants["picked"] ?? "none"
  const dots = SESSION_BEATS.map((_, i) => (i <= step ? "●" : "○")).join("")
  return h.div.class("g-tui-body").children(
    h.div
      .class("g-tui-bar")
      .children(
        h.span.class("g-tui-bold").children("Meno's paradox"),
        h.span.class("g-tui-muted").children(`Meno 80d   Step ${step + 1} of ${SESSION_BEATS.length}`)
      ),
    h.div.class("g-tui-tree").children(
      PREMISES.map((p, idx) => {
        const sig = derivePremiseSignal(beat, p.id, reading, picked === "none" ? null : picked)
        const cls =
          sig?.state === "conflict"
            ? "g-tui-conflict"
            : sig?.link === "link1"
              ? "g-tui-link1"
              : sig?.state === "own"
                ? "g-tui-own"
                : ""
        const branch = idx < 2 ? "├─" : "└─"
        return h.button
          .attr("type", "button")
          .key(p.id)
          .class(`g-tui-row ${cls}`)
          .on("click", ctx.pick("picked", picked === p.id ? "none" : p.id))
          .children(`${branch} [${idx + 1}] ${p.label}`)
      }),
      beat.half && h.div.class("g-tui-line g-tui-own").children(`│   └─ own  ${EXAMPLES[reading]}`),
      h.div
        .class(`g-tui-line ${beat.conclusion !== undefined && reading === "half" ? "g-tui-attention" : ""}`)
        .children(`╰──⇒ ${CONCLUSION}`)
    ),
    h.div
      .class("g-tui-caption")
      .children(beat.says.map((phrase) => (typeof phrase === "string" ? phrase : phrase.text)).join("")),
    beat.ask !== undefined && h.div.class("g-tui-line g-tui-bold").children(beat.ask),
    h.div.class("g-tui-footer").children(
      h.span.children(dots),
      h.span.children(
        h.button
          .attr("type", "button")
          .class("g-tui-key")
          .on("click", ctx.to(SESSION_BEATS[Math.max(0, step - 1)]?.id ?? "beat-1"))
          .children("← prev"),
        h.button
          .attr("type", "button")
          .class("g-tui-key")
          .on("click", ctx.to(SESSION_BEATS[Math.min(SESSION_BEATS.length - 1, step + 1)]?.id ?? "beat-5"))
          .children("→ next")
      )
    )
  )
}
