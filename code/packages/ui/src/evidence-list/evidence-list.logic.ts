/** Every check behind a level: what was asked, how the agent graded it, and what the learner changed. */
import type { MenuOptions, Signal } from "@tutor/design-system/options"
import type { Agent, Outcome } from "@tutor/domain"
import type { DateTime } from "effect"
import type { ConfirmDialogOptions } from "../confirm-dialog/confirm-dialog.logic.ts"
import { agentNames } from "../provenance/provenance.logic.ts"

export type CheckStatus =
  | { readonly _tag: "Recorded" }
  /** The learner changed the agent's grade. Theirs is drawn as their own, beside the agent's. */
  | { readonly _tag: "Corrected"; readonly to: Outcome; readonly at: DateTime.DateTime }
  /** Removed from the level. It stays in the list, struck through. */
  | { readonly _tag: "Voided"; readonly reason: string }

export interface EvidenceCheck {
  /** Stable, and unique in the list. */
  readonly key: string
  /** What was asked. */
  readonly question: string
  /** What the learner said, when there were words. */
  readonly answer?: string
  /** The agent's grade. */
  readonly outcome: Outcome
  readonly by: Agent
  readonly at: DateTime.DateTime
  readonly status: CheckStatus
  /** Only in History, where every skill's checks sit together. */
  readonly skill?: string
  readonly course?: string
}

export type CheckAction = "change" | "remove"

/** What every check row needs from the page: which menu and which details are open. */
export interface CheckControls<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly menuOpen: string | null
  readonly onMenu: (check: string, open: boolean) => M
  readonly onPick: (check: string, action: CheckAction) => M
  readonly detailsOpen: string | null
  readonly onDetails: (check: string, open: boolean) => M
}

/** Removing a grade the learner can't get back. One with Undo happens at once, with a toast, and never asks. */
export interface ConfirmVoid<M> {
  /** The check it's about. */
  readonly check: string
  readonly working?: boolean
  readonly error?: string | undefined
  readonly onConfirm: M
  readonly onClose: M
}

export interface EvidenceListOptions<M> extends CheckControls<M> {
  /** What it lists, for screen readers: "Checks of Recollection". */
  readonly label: string
  /** `history` adds each check's skill and course. */
  readonly scope?: "skill" | "history"
  readonly checks: ReadonlyArray<EvidenceCheck>
  readonly loading?: boolean
  readonly confirming?: ConfirmVoid<M> | undefined
}

const said: Record<Outcome, string> = { correct: "Correct", partial: "Partly right", wrong: "Wrong" }

/** Correct carries agree's ring and wrong carries conflict's strike. Partly right is plain words. */
export const outcomeSignal = (outcome: Outcome): Signal | undefined =>
  outcome === "correct" ? { state: "agree" } : outcome === "wrong" ? { state: "conflict" } : undefined

export interface CheckLook {
  /** The grade that counts now, and its signal. */
  readonly grade: { readonly words: string; readonly signal: Signal | undefined }
  /** The agent's grade, once the learner changed it: "Claude Code said wrong". */
  readonly original: string | undefined
  /** Why it no longer counts. */
  readonly voided: string | undefined
  readonly menu: boolean
}

export const checkLook = ({ by, outcome, status }: Pick<EvidenceCheck, "by" | "outcome" | "status">): CheckLook => {
  switch (status._tag) {
    case "Recorded":
      return {
        grade: { words: said[outcome], signal: outcomeSignal(outcome) },
        original: undefined,
        voided: undefined,
        menu: true
      }
    case "Corrected":
      return {
        grade: { words: said[status.to], signal: { state: "own" } },
        original: `${agentNames[by]} said ${said[outcome].toLowerCase()}`,
        voided: undefined,
        menu: true
      }
    case "Voided":
      return {
        grade: { words: "Removed", signal: undefined },
        original: undefined,
        voided: status.reason,
        menu: false
      }
  }
}

export const checkMenu = <M>(o: CheckControls<M>, check: EvidenceCheck): MenuOptions<M, CheckAction> => ({
  key: `${o.key}:menu:${check.key}`,
  label: `Actions for the check "${check.question}"`,
  open: o.menuOpen === check.key,
  items: [
    { value: "change", label: "Change this grade" },
    { value: "remove", label: "Remove this grade" }
  ],
  onToggle: (open) => o.onMenu(check.key, open),
  onPick: (action) => o.onPick(check.key, action)
})

export const checkDetailsLabel = (check: Pick<EvidenceCheck, "answer">): string =>
  check.answer === undefined ? "Who graded it" : "Your answer"

export const voidDialog = <M>(
  o: Pick<EvidenceListOptions<M>, "key">,
  confirm: ConfirmVoid<M>
): ConfirmDialogOptions<M> => ({
  key: `${o.key}:remove`,
  open: true,
  title: "Remove this grade?",
  losses: ["It stops counting towards your level, which is worked out again without it."],
  recovery: "You can't undo this.",
  confirm: "Remove the grade",
  working: confirm.working === true ? "Removing" : undefined,
  error: confirm.error,
  onConfirm: confirm.onConfirm,
  onClose: confirm.onClose
})

export const EVIDENCE_EMPTY = {
  title: "No checks yet",
  body: "Each time the tutor checks this skill, it shows here with its grade."
} as const
