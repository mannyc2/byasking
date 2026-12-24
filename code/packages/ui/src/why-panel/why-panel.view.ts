import type { LinkKit } from "../kit/kit.ts"
import { Provenance } from "../provenance/provenance.view.ts"
import {
  EVIDENCE_TITLE,
  quoted,
  type WhyContent,
  whyFailed,
  type WhyPanelOptions,
  whySheet
} from "./why-panel.logic.ts"

const body = <M>(Ui: LinkKit<M>, content: WhyContent<M>) => {
  switch (content._tag) {
    case "Loading":
      return Ui.Loading({ role: "reading", lines: 3 })
    case "Failed":
      return Ui.ErrorState(whyFailed(content.onRetry))
    case "Ready":
      return Ui.Stack({ gap: 5 }).children(
        Ui.Text({ role: "reading" }).children(content.claim),
        content.evidence.length > 0 &&
          Ui.Stack({ gap: 3 }).children(
            Ui.Text({ role: "label" }).children(EVIDENCE_TITLE),
            content.evidence.map(({ from, quote }, i) =>
              Ui.Quote({ words: quoted(quote), from, kind: "c-quote" }).key(`${i}:${quote}`)
            )
          ),
        Ui.Divider(),
        Provenance(Ui, content.made)
      )
  }
}

export const WhyPanel = <M>(Ui: LinkKit<M>, o: WhyPanelOptions<M>) => Ui.Sheet(whySheet(o), body(Ui, o.content))
