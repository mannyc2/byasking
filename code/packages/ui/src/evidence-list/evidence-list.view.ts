import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import type { Kit, LinkKit } from "../kit/kit.ts"
import { Provenance } from "../provenance/provenance.view.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import {
  type CheckControls,
  checkDetailsLabel,
  type CheckLook,
  checkLook,
  checkMenu,
  EVIDENCE_EMPTY,
  type EvidenceCheck,
  type EvidenceListOptions,
  voidDialog
} from "./evidence-list.logic.ts"

/**
 * The grade that counts, as a badge: agree's check, the learner's own dashes, and a plain cross for a miss. A terminal has
 * the signal's own form.
 */
export const GradeBadge = <M>(Ui: Kit<M>, { signal, words }: CheckLook["grade"]) => {
  if (Ui.surface === "tui") {
    return Ui.Text({ nowrap: true }).children(signal === undefined ? words : Ui.Mark(signal).children(words))
  }
  switch (signal?.state) {
    case "agree":
      return Ui.Badge({ label: words, tone: "done" })
    case "own":
      return Ui.Badge({ label: words, tone: "own", icon: "studio" })
    case "conflict":
      return Ui.Badge({ label: words, icon: "close" })
    default:
      return Ui.Badge({ label: words })
  }
}

/**
 * One check: what was asked, the grade that counts, and when. A grade the learner changed is dashed as theirs, with the
 * agent's beside it. A removed one is struck through and stays in the list.
 */
const checkRow = <M>(Ui: Kit<M>, o: CheckControls<M>, check: EvidenceCheck) => {
  const look = checkLook(check)
  const voided = look.voided !== undefined
  const muted = { role: "small", tone: "muted" } as const
  const head =
    Ui.surface === "web" ? Ui.Block({ web: "c-check-main" }) : Ui.Row({ gap: 3, align: "start", justify: "between" })
  const words = Ui.look(Ui.Stack({ gap: 1 }), {
    web: "c-check-words",
    native: { flexGrow: 1, flexShrink: 1 },
    tui: { flexGrow: 1, flexShrink: 1, flexBasis: 0 }
  })
  return {
    key: check.key,
    look: { web: "c-check", attrs: { "data-voided": voided ? "" : undefined } },
    content: [
      head.children(
        words.children(
          Ui.Text({ role: "label", ...(voided && { tone: "muted" }) }).children(
            voided ? Ui.Mark({ state: "conflict" }).children(check.question) : check.question
          ),
          Ui.Row({ gap: Ui.surface === "tui" ? 4 : 3, wrap: true }).children(
            GradeBadge(Ui, look.grade),
            look.original !== undefined && Ui.Span(muted).children(look.original),
            look.voided !== undefined && Ui.Span(muted).children(look.voided),
            Ui.Time({ at: check.at, now: o.now, ...muted })
          )
        ),
        look.menu && Ui.Menu(checkMenu(o, check))
      ),
      Ui.Disclosure(
        {
          key: `${o.key}:details:${check.key}`,
          label: checkDetailsLabel(check),
          open: o.detailsOpen === check.key,
          onToggle: (open) => o.onDetails(check.key, open)
        },
        Ui.Stack({ gap: 3 }).children(
          check.answer !== undefined && Ui.Text({ role: "reading" }).children(quoted(check.answer)),
          Provenance(Ui, { by: check.by, at: check.at, now: o.now }),
          check.status._tag === "Corrected" && Provenance(Ui, { by: "learner", at: check.status.at, now: o.now })
        )
      )
    ]
  }
}

export const EvidenceList = <M>(Ui: LinkKit<M>, o: EvidenceListOptions<M>) => {
  if (o.loading === true) return Ui.DataList({ label: o.label, loading: true }, [])
  if (o.checks.length === 0) return Ui.EmptyState(EVIDENCE_EMPTY)
  return Ui.Stack({ gap: 4 }).children(
    Ui.Rows(
      { label: o.label, kind: "c-check-rows" },
      o.checks.map((check) => checkRow(Ui, o, check))
    ),
    o.confirming !== undefined && ConfirmDialog(Ui, voidDialog(o, o.confirming))
  )
}
