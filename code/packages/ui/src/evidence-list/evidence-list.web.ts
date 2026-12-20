import { Disclosure, Mark, Menu, Row, Span, Stack, Text, Time } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.web.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { EmptyState } from "../page/page.web.ts"
import { Provenance } from "../provenance/provenance.web.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import {
  checkDetailsLabel,
  checkLook,
  checkMenu,
  type CheckControls,
  EVIDENCE_EMPTY,
  type EvidenceCheck,
  type EvidenceListOptions,
  voidDialog
} from "./evidence-list.logic.ts"

/**
 * One check: what was asked, the grade that counts in its signal's form, and when. A grade the learner changed is
 * dashed as theirs, with the agent's beside it. A removed one is struck through and stays in the list.
 */
export const CheckItem = <M>(
  h: Html.H<M>,
  o: CheckControls<M> & { readonly scope?: "skill" | "history" },
  check: EvidenceCheck
) => {
  const look = checkLook(check)
  const voided = look.voided !== undefined
  const { signal, words } = look.grade
  return h.li
    .class("c-check")
    .key(check.key)
    .attr("data-voided", voided ? "" : undefined)
    .children(
      h.div
        .class("c-check-main")
        .children(
          Stack(h, { gap: 1 }).children(
            o.scope === "history" &&
              Row(h, { gap: 3, wrap: true }).children(
                check.skill !== undefined && Span(h, { role: "small", tone: "muted" }).children(check.skill),
                check.course !== undefined && Span(h, { role: "small", tone: "muted" }).children(check.course)
              ),
            Text(h, { role: "label", tone: voided ? "muted" : "default" }).children(
              voided ? Mark(h, { state: "conflict" }).children(check.question) : check.question
            ),
            Row(h, { gap: 3, wrap: true, align: "baseline" }).children(
              Span(h, { role: "small" }).children(signal === undefined ? words : Mark(h, signal).children(words)),
              look.original !== undefined && Span(h, { role: "small", tone: "muted" }).children(look.original),
              look.voided !== undefined && Span(h, { role: "small", tone: "muted" }).children(look.voided),
              Time(h, { at: check.at, now: o.now, role: "small", tone: "muted" })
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

export const EvidenceList = <M>(h: Html.H<M>, o: EvidenceListOptions<M>) => {
  if (o.loading === true) return DataList(h, { label: o.label, loading: true }, [])
  if (o.checks.length === 0) return EmptyState(h, EVIDENCE_EMPTY)
  return Stack(h, { gap: 4 }).children(
    h.ul
      .class("c-checks")
      .attr("aria-label", o.label)
      .children(o.checks.map((check) => CheckItem(h, o, check))),
    o.confirming !== undefined && ConfirmDialog(h, voidDialog(o, o.confirming))
  )
}
