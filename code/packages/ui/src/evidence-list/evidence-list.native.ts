import type { Native } from "@effect/ui-native"
import { Disclosure, Mark, Menu, Row, Stack, Text, Time } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.native.ts"
import { DataList } from "../data-list/data-list.native.ts"
import { EmptyState } from "../page/page.native.ts"
import { Provenance } from "../provenance/provenance.native.ts"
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

/** A row of a list, ruled above. */
export const listRow = <M>(h: Native.Tags<M>) =>
  h.view.style({ gap: space[1], paddingVertical: space[3], borderTopWidth: 1, borderTopColor: color.line })

/**
 * One check: what was asked, the grade that counts in its signal's form, and when. A grade the learner changed is
 * dashed as theirs, with the agent's beside it. A removed one is struck through and stays in the list.
 */
export const CheckItem = <M>(
  h: Native.Tags<M>,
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
        Stack(h, { gap: 1 })
          .style({ flexShrink: 1 })
          .children(
            o.scope === "history" &&
              Row(h, { gap: 3, wrap: true }).children(
                check.skill !== undefined && Text(h, { role: "small", tone: "muted" }).children(check.skill),
                check.course !== undefined && Text(h, { role: "small", tone: "muted" }).children(check.course)
              ),
            Text(h, { role: "label", tone: voided ? "muted" : "default" }).children(
              voided ? Mark(h, { state: "conflict" }).children(check.question) : check.question
            ),
            Row(h, { gap: 3, wrap: true }).children(
              Text(h, { role: "small" }).children(signal === undefined ? words : Mark(h, signal).children(words)),
              look.original !== undefined && Text(h, { role: "small", tone: "muted" }).children(look.original),
              look.voided !== undefined && Text(h, { role: "small", tone: "muted" }).children(look.voided),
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

export const EvidenceList = <M>(h: Native.Tags<M>, o: EvidenceListOptions<M>) => {
  if (o.loading === true) return DataList(h, { label: o.label, loading: true }, [])
  if (o.checks.length === 0) return EmptyState(h, EVIDENCE_EMPTY)
  return Stack(h, { gap: 4 }).children(
    h.view
      .props({ role: "list", accessibilityLabel: o.label })
      .style({ borderBottomWidth: 1, borderBottomColor: color.line })
      .children(o.checks.map((check) => CheckItem(h, o, check))),
    o.confirming !== undefined && ConfirmDialog(h, voidDialog(o, o.confirming))
  )
}
