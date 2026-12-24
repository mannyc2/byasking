import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { editableCodeLineExhibit } from "../src/exhibits/code-line-editable.exhibit.ts"
import { alone, play } from "./support.ts"

const line4 = HtmlLocator.label("Line 4")

describe("the editable CodeLine exhibit", () => {
  it.effect("draws the fourth line as a field named by its number, with the line's signal", () =>
    alone(
      Effect.gen(function* () {
        const guess = yield* play(editableCodeLineExhibit, { state: "guess" })
        yield* guess.expect(line4).toHaveValue("const newSide = side * 2")
        yield* guess.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": "conflict" })
        yield* guess.expect(Locator.text("const doubled = area * 2")).toExist()
        yield* guess.type(line4, "const newSide = Math.sqrt(")
        expect(guess.root.model()).toMatchObject({ state: "typing" })

        const typing = yield* play(editableCodeLineExhibit, { state: "typing" })
        yield* typing.expect(line4).toHaveValue("const newSide = Math.sqrt(")
        yield* typing.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": false })
        yield* typing.keydown(line4, "Enter")
        expect(typing.root.model()).toMatchObject({ state: "fixed" })

        const fixed = yield* play(editableCodeLineExhibit, { state: "fixed" })
        yield* fixed.expect(line4).toHaveValue("const newSide = Math.sqrt(doubled)")
        yield* fixed.expect(Locator.attr("data-editable")).toHaveAttributes({ "data-state": "agree" })
        yield* fixed.expect(Locator.attr("data-dimmed")).toHaveCount(3)
      })
    )
  )
})
