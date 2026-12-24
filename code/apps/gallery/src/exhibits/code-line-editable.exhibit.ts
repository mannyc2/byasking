import * as Ios from "@tutor/design-system/native"
import type { Signal } from "@tutor/design-system/options"
import * as Web from "@tutor/design-system/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

const PROGRAM = ["const side = 2", "const area = side * side", "const doubled = area * 2", "const newSide = side * 2"]
/** The line the learner changes: the boy's guess, in code. */
const EDITED = 4
const fixes: Readonly<Record<string, string>> = {
  guess: "const newSide = side * 2",
  typing: "const newSide = Math.sqrt(",
  fixed: "const newSide = Math.sqrt(doubled)"
}
const lineSignal = (state: string): Signal | undefined =>
  state === "guess" ? { state: "conflict" } : state === "fixed" ? { state: "agree" } : undefined

const lineOptions = (ctx: Ctx, number: number) =>
  number !== EDITED
    ? { number, dimmed: ctx.state === "fixed" }
    : {
        number,
        signal: lineSignal(ctx.state),
        editable: {
          value: fixes[ctx.state] ?? "",
          onUpdate: (value: string) => ctx.to(value.includes("sqrt") ? "typing" : "guess"),
          onSubmit: () => ctx.to("fixed"),
          onCancel: ctx.to("guess")
        }
      }

export const editableCodeLineExhibit = defineExhibit({
  id: "code-line-editable",
  title: "CodeLine, editable",
  group: "Primitives",
  summary:
    "A line of code the learner changes in place: a field with the line's text, named by its number. Return sends it, and Escape (a button on iOS) puts it back.",
  code: ["CodeLine(h, { number: 4, editable: { value, onUpdate, onSubmit, onCancel } })"],
  states: {
    guess: ["The guess", "The line as given, struck as a conflict."],
    typing: ["Typing", "Changed partway, with no signal yet."],
    fixed: ["Fixed", "Sent and agreed, and the other lines step back."]
  },
  mcp: false,
  defaultViewport: "desktop",
  ...composed(({ draw }, ctx) =>
    draw(Web.Code<Sync>, Ios.Code, "Doubling a square").children(
      PROGRAM.map((text, index) => {
        const options = lineOptions(ctx, index + 1)
        const line = draw(Web.CodeLine<Sync>, Ios.CodeLine, options).key(String(index))
        return "editable" in options ? line : line.children(text)
      })
    )
  )
})
