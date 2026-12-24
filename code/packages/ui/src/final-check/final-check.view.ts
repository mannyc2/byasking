import { Due } from "../due/due.view.ts"
import type { Kit } from "../kit/kit.ts"
import { AGAIN_LABEL, type FinalCheckOptions, finalWords, startButton } from "./final-check.logic.ts"

export const FinalCheck = <M>(Ui: Kit<M>, o: FinalCheckOptions<M>) => {
  const { body, title } = finalWords(o)
  const start = startButton(o)
  const root = Ui.surface === "web" ? Ui.Block({ web: "c-final" }) : Ui.Stack({ gap: 5 })
  return root.children(
    Ui.Emblem({ title: o.course, size: "large" }),
    Ui.Stack({ gap: 2 }).children(
      Ui.Heading(2, { role: "title" }).children(Ui.phrases(title)),
      Ui.Text({ tone: "quiet" }).children(body)
    ),
    o.stage === "passed" && Ui.Facts({ layout: "rows" }, [{ label: AGAIN_LABEL, value: Due(Ui, o.again) }]),
    start !== undefined && Ui.Pressable(start)
  )
}
