import type { OpenTui } from "@effect/ui-opentui"
import { color, Disclosure, grow, Mark, Menu, Row, Stack, Text, Time } from "@tutor/design-system/tui"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.tui.ts"
import { DataList } from "../data-list/data-list.tui.ts"
import { EmptyState } from "../page/page.tui.ts"
import { Provenance } from "../provenance/provenance.tui.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import {
  type CheckControls,
  checkDetailsLabel,
  checkLook,
  checkMenu,
  EVIDENCE_EMPTY,
  type EvidenceCheck,
  type EvidenceListOptions,
  voidDialog
} from "./evidence-list.logic.ts"

/** A row of a list, ruled above. */
export const listRow = <M>(h: OpenTui.Tags<M>) =>
  h.box.style({ flexDirection: "column", flexShrink: 0, border: ["top"], borderColor: color.line })

/**
 * One check: what was asked, the grade that counts in its signal's form, and when. A grade the learner changed is
 * theirs, with the agent's beside it. A removed one is struck through and stays in the list.
 */
export const CheckItem = <M>(
  h: OpenTui.Tags<M>,
  o: CheckControls<M> & { readonly scope?: "skill" | "history" },
  check: EvidenceCheck
) => {
  const look = checkLook(check)
  const voided = look.voided !== undefined
  const { signal, words } = look.grade
  return listRow(h)
    .key(check.key)
    .children(
      Row(h, { gap: 3, align: "start", justify: "between" }).children(
        grow(Stack(h)).children(
          o.scope === "history" &&
            Row(h, { gap: 4, wrap: true }).children(
              check.skill !== undefined && Text(h, { tone: "muted" }).children(check.skill),
              check.course !== undefined && Text(h, { tone: "muted" }).children(check.course)
            ),
          Text(h, voided ? { tone: "muted" } : { role: "label" }).children(
            voided ? Mark(h, { state: "conflict" }).children(check.question) : check.question
          ),
          Row(h, { gap: 4, wrap: true }).children(
            Text(h).children(signal === undefined ? words : Mark(h, signal).children(words)),
            look.original !== undefined && Text(h, { tone: "muted" }).children(look.original),
            look.voided !== undefined && Text(h, { tone: "muted" }).children(look.voided),
            Time(h, { at: check.at, now: o.now, tone: "muted" })
          )
        ),
        look.menu && Menu(h, checkMenu(o, check))
      ),
      Disclosure(
        h,
        {
          key: `${o.key}:details:${check.key}`,
          label: checkDetailsLabel(check),
          open: o.detailsOpen === check.key,
          onToggle: (open) => o.onDetails(check.key, open)
        },
        Stack(h, { gap: 3 }).children(
          check.answer !== undefined && Text(h, { role: "reading" }).children(quoted(check.answer)),
          Provenance(h, { by: check.by, at: check.at, now: o.now }),
          check.status._tag === "Corrected" && Provenance(h, { by: "learner", at: check.status.at, now: o.now })
        )
      )
    )
}

export const EvidenceList = <M>(h: OpenTui.Tags<M>, o: EvidenceListOptions<M>) => {
  if (o.loading === true) return DataList(h, { label: o.label, loading: true }, [])
  if (o.checks.length === 0) return EmptyState(h, EVIDENCE_EMPTY)
  return Stack(h, { gap: 4 }).children(
    Stack(h)
      .attr("aria-label", o.label)
      .children(o.checks.map((check) => CheckItem(h, o, check))),
    o.confirming !== undefined && ConfirmDialog(h, voidDialog(o, o.confirming))
  )
}
