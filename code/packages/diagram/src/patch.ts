/**
 * Between the patches the tutor's wire carries, all six RFC 6902 operations, and those the engine applies: add, remove
 * and replace. A move is a remove and an add, a copy an add of what is there, and a test passes or refuses the patch.
 */
import type * as Diagram from "@effect-diagram/core/Diagram"
import * as Part from "@effect-diagram/doc/Part"
import * as Patch from "@effect-diagram/doc/Patch"
import { Option, Result } from "effect"
import type { DiagramPatch, DiagramPatchOp } from "./types.ts"

/** Why an operation can't be read against the document: its path, and what is wrong there. */
export interface PatchFault {
  readonly at: string
  readonly message: string
}

/** The engine's patch on the wire, without the words it carries for a person. */
export const fromEnginePatch = (patch: Patch.Patch): DiagramPatch =>
  patch.map((op) =>
    op.op === "remove" ? { op: "remove", path: op.path } : { op: op.op, path: op.path, value: op.value }
  )

/** What a pointer names in the document, by index or by id; none when nothing is there. */
const valueAt = (diagram: Diagram.Diagram<unknown, unknown>, doc: unknown, at: string): Option.Option<unknown> =>
  at === ""
    ? Option.some(doc)
    : Part.fromIdPointer(diagram)(doc, at).pipe(
        Option.flatMap(Part.tokens),
        Option.flatMap((path) => Option.fromUndefinedOr(Part.valueAt(doc, path)))
      )

/** One operation as the engine's own, read against the document it would change. */
const engineOps = (
  diagram: Diagram.Diagram<unknown, unknown>,
  doc: unknown,
  op: DiagramPatchOp
): Result.Result<Patch.Patch, PatchFault> => {
  if (op.op === "remove") return Result.succeed([{ op: "remove", path: op.path }])
  if (op.op === "add" || op.op === "replace") {
    return Result.succeed([{ op: op.op, path: op.path, value: Patch.toJson(op.value) }])
  }
  const at = op.op === "test" ? op.path : op.from
  return Option.match(valueAt(diagram, doc, at), {
    onNone: () => Result.fail({ at, message: `nothing is at ${at} to ${op.op}` }),
    onSome: (found) => {
      if (op.op === "test") {
        return Patch.same(found, op.value)
          ? Result.succeed(Patch.empty)
          : Result.fail({ at, message: `${at} is not what the patch was made against` })
      }
      const add = { op: "add", path: op.path, value: Patch.toJson(found) } as const
      return Result.succeed(op.op === "move" ? [{ op: "remove", path: op.from }, add] : [add])
    }
  })
}

/**
 * A wire patch as the engine applies it, read against the encoded document one operation after another, since a move or
 * a test sees what the operations before it left.
 */
export const toEnginePatch = (
  diagram: Diagram.Diagram<unknown, unknown>,
  encoded: unknown,
  patch: DiagramPatch
): Result.Result<Patch.Patch, PatchFault> => {
  // Nothing in an add, a remove or a replace depends on the document, so most patches need no walk.
  const walks = patch.some((op) => op.op === "move" || op.op === "copy" || op.op === "test")
  const out: Array<Patch.Operation> = []
  let doc = encoded
  for (const op of patch) {
    const ops = engineOps(diagram, doc, op)
    if (Result.isFailure(ops)) return Result.fail(ops.failure)
    out.push(...ops.success)
    if (!walks) continue
    // Halfway through a patch the document may not be a diagram yet, which every stable way to apply one refuses.
    // @effect-diagnostics-next-line unstableApiUsage:off
    const next = Patch.applyUnchecked(diagram)(doc, ops.success)
    if (Result.isFailure(next)) {
      const { reason } = next.failure
      const why = reason._tag === "TooLarge" ? undefined : reason.problems[0]?.message
      return Result.fail({ at: op.path, message: why ?? `nothing at ${op.path} to ${op.op}` })
    }
    doc = next.success
  }
  return Result.succeed(out)
}
