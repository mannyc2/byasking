import type { SheetOptions } from "@tutor/design-system/options"
import type { ErrorStateOptions } from "../page/page.logic.ts"
import type { ProvenanceOptions } from "../provenance/provenance.logic.ts"

/** What the tutor had to go on: the learner's words, or a passage. */
export interface WhyEvidence {
  readonly quote: string
  /** Where it's from: "Your answer on Tuesday", "Meno 85d". */
  readonly from: string
}

export type WhyContent<M> =
  | { readonly _tag: "Loading" }
  | { readonly _tag: "Failed"; readonly onRetry: M }
  | {
      readonly _tag: "Ready"
      /** One sentence. */
      readonly claim: string
      readonly evidence: ReadonlyArray<WhyEvidence>
      readonly made: ProvenanceOptions
    }

/** Why the tutor thinks something, opened from that thing's menu. It sits beside the stage, so both can be read. */
export interface WhyPanelOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly open: boolean
  readonly onClose: M
  readonly content: WhyContent<M>
}

export const whySheet = <M>({ key, onClose, open }: WhyPanelOptions<M>): SheetOptions<M> => ({
  key,
  open,
  onClose,
  title: "Why the tutor thinks this",
  beside: true
})

export const whyFailed = <M>(onRetry: M): ErrorStateOptions<M> => ({ cause: "failed", what: "the reasons", onRetry })

/** In quotation marks, so nobody takes it for the tutor's own sentence. */
export const quoted = (quote: string): string => `“${quote}”`

export const EVIDENCE_TITLE = "What it's based on"
