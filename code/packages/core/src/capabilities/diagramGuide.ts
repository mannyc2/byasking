import { Effect, Match, Option } from "effect"
import * as Agent from "@effect-diagram/agent/Agent"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Types from "@effect-diagram/types/Types"
import { diagramTypeNamed, encodeModel, resolveDiagramType, writeMermaid } from "@tutor/diagram/engine"
import type { DiagramTypeName } from "@tutor/diagram/types"
import type { DiagramGuide, DiagramTypeAdvice, GuideDiagram } from "./diagramViews.ts"

// The guide to the 33 types, from effect-diagram's own, told in terms of the tutor's tools.

const PICK_ADVICE =
  "Pick the type that fits, then call guide_diagram with its type for the JSON Schema, an example and the problem " +
  "codes. If none fits, say it in words: no diagram is an answer."

const WRITE_ADVICE =
  "Write the diagram as Model JSON shaped like the example, or as Mermaid, and send it to check_diagram. Mistakes " +
  "come back as problems, never errors: each has `at` (an id-pointer such as /edges/a->b/to) and often a `fix` " +
  "patch. Apply the fixes, check again, then show it with show_diagram. Change a shown diagram with patch_diagram " +
  "against its revision, and keep `undo` to step back."

/** effect-diagram's ranking, by the folder names the tutor's tools use; a type not built in is left out. */
const advised = (types: ReadonlyArray<{ readonly type: string; readonly use: string; readonly avoid: string }>) =>
  types.flatMap(({ avoid, type, use }): ReadonlyArray<DiagramTypeAdvice> =>
    Option.match(diagramTypeNamed(type), { onNone: () => [], onSome: (folder) => [{ type: folder, use, avoid }] })
  )

const exampleOf = (folder: DiagramTypeName) => {
  const model = encodeModel(folder, resolveDiagramType(folder).guide.example)
  return { model, mermaid: writeMermaid(folder, model) }
}

/** Ranks the types for a need, or teaches one type; with neither, lists them all. */
export const guideWith = (input: GuideDiagram): Effect.Effect<DiagramGuide> =>
  Agent.guide(
    input.type === undefined
      ? input.need === undefined
        ? {}
        : { need: input.need }
      : { type: resolveDiagramType(input.type).name }
  ).pipe(
    Effect.provideService(Diagram.Types, Types.all),
    Effect.map(
      Match.valueTags({
        Types: ({ types }): DiagramGuide => ({ advice: PICK_ADVICE, types: advised(types), detail: null }),
        Type: ({ codes, schema, type }): DiagramGuide =>
          Option.match(diagramTypeNamed(type), {
            onNone: () => ({ advice: PICK_ADVICE, types: [], detail: null }),
            onSome: (folder) => {
              const { avoid, use } = resolveDiagramType(folder).guide
              return {
                advice: WRITE_ADVICE,
                types: [{ type: folder, use, avoid }],
                detail: { type: folder, use, avoid, jsonSchema: schema, example: exampleOf(folder), codes }
              }
            }
          }),
        Refused: ({ advice }): DiagramGuide => ({ advice, types: [], detail: null })
      })
    )
  )
