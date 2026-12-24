/** Every type effect-diagram has, and Mermaid. They weigh far more than a flowchart, so this loads once one is shown. */
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Types from "@effect-diagram/types/Types"
import { DiagramSource } from "@tutor/diagram/types"
import { Effect, Result } from "effect"
import { diagramToFlowchartModel } from "./diagram-scene.logic.ts"
import { drawForms, pictureOf } from "./diagram-scene.picture.web.ts"

const readMermaid = Mermaid.read(Types.all)

/** A source's type and its model, checked. */
const readSource = DiagramSource.match({
  Simple: (source) =>
    Result.succeed({ type: Types.byFolder.flowchart.mermaid.diagram, model: diagramToFlowchartModel(source) }),
  Model: ({ model, type: folder }) => {
    const { diagram: type }: Types.Entry["mermaid"] = Types.byFolder[folder].mermaid
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- the library lists every type with its model as `any`
    return Result.map(Diagram.check(type, model), (checked) => ({ type, model: checked }))
  },
  Mermaid: ({ text }) =>
    Result.flatMap(readMermaid(text), (read) =>
      Result.map(
        Result.fromOption(Diagram.byName(Types.all, read.type), () => "UnknownType" as const),
        (type) => ({ type, model: read.model })
      )
    )
})

export const AnyPicture = pictureOf("AnyDiagramPicture", (drawing) =>
  // oxlint-disable-next-line typescript/no-unsafe-argument -- each source above pairs a type with its own checked model
  Effect.flatMap(Effect.fromResult(readSource(drawing.source)), ({ model, type }) => drawForms(type, model, drawing))
)
