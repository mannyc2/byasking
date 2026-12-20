import { Option, Result } from "effect"
import type * as Diagram from "@effect-diagram/core/Diagram"
import * as Part from "@effect-diagram/doc/Part"
import * as Patch from "@effect-diagram/doc/Patch"
import * as Problem from "@effect-diagram/doc/Problem"
import type { DiagramPatch, DiagramPatchOp } from "@tutor/diagram/types"
import { encodeModel, problemsOf } from "./diagramSource.ts"

// RFC 6902 on an effect-diagram model. effect-diagram's `Patch.apply` takes add, remove and replace, with paths that
// may name a part by its id (`/nodes/b/label`). `test`, `move` and `copy` read the model as it stands when they come,
// so the operations before them land first, and they become add and remove operations on what they read.

/** A patch applied: the model after it, and the add, remove and replace operations it came to, for `Patch.invert`. */
export interface Applied {
  readonly model: unknown
  readonly operations: Patch.Patch
}

type Failed = ReadonlyArray<Problem.Problem>

const operationOf = (op: Exclude<DiagramPatchOp, { readonly op: "test" | "move" | "copy" }>): Patch.Operation =>
  op.op === "remove" ? { op: "remove", path: op.path } : { op: op.op, path: op.path, value: Patch.toJson(op.value) }

/** The value at a path, which may name parts by id, in the model as it stands. */
const valueAt = (diagram: Diagram.Any, model: unknown, path: string): Result.Result<unknown, Failed> =>
  Result.flatMap(Result.mapError(Patch.resolve(diagram)(model, [{ op: "remove", path }]), problemsOf), (resolved) =>
    Option.match(Option.flatMap(Option.fromUndefinedOr(resolved[0]?.path), Part.tokens), {
      onNone: () => Result.fail([Problem.make("dangling-ref", path, `${path} names nothing in the diagram`)]),
      onSome: (tokens) => Result.succeed(Part.valueAt(encodeModel(diagram, model), tokens))
    })
  )

/** Applies an RFC 6902 patch to a decoded model, every check running on what it gives. */
export const applyPatch = (
  diagram: Diagram.Any,
  model: unknown,
  patch: DiagramPatch
): Result.Result<Applied, Failed> => {
  let current = model
  let pending: Array<Patch.Operation> = []
  const operations: Array<Patch.Operation> = []
  const land = (): Result.Result<unknown, Failed> => {
    if (pending.length === 0) return Result.succeed(current)
    const landed = Result.mapError(Patch.apply(diagram)(current, pending), problemsOf)
    pending = []
    return landed
  }
  const queue = (...ops: ReadonlyArray<Patch.Operation>) => {
    pending.push(...ops)
    operations.push(...ops)
  }
  for (const op of patch) {
    if (op.op === "add" || op.op === "remove" || op.op === "replace") {
      queue(operationOf(op))
      continue
    }
    const landed = land()
    if (Result.isFailure(landed)) return Result.fail(landed.failure)
    current = landed.success
    const read = valueAt(diagram, current, op.op === "test" ? op.path : op.from)
    if (Result.isFailure(read)) return Result.fail(read.failure)
    if (op.op === "test") {
      if (!Patch.same(read.success, op.value)) {
        return Result.fail([
          Problem.make("wrong-value", op.path, `test failed: ${op.path} isn't what the patch expects`)
        ])
      }
      continue
    }
    const value = Patch.toJson(read.success)
    if (op.op === "move") queue({ op: "remove", path: op.from })
    queue({ op: "add", path: op.path, value })
  }
  return Result.map(land(), (after) => ({ model: after, operations }))
}

/** The patch that takes the model back, from the operations a patch came to. */
export const undoOf = (diagram: Diagram.Any, before: unknown, applied: Applied): Result.Result<Patch.Patch, Failed> =>
  Result.mapError(Patch.invert(diagram)(before, applied.operations), problemsOf)
