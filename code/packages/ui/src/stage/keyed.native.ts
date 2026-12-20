import type { View } from "effect/ui"

/**
 * On iOS `Announce` and `Graph` are components, and the runtime tells two on one screen apart only by their keys. The
 * primitives take none, so this gives one.
 */
export const keyed = <M, R>(key: string, child: View.Child<M, R>): View.Child<M, R> => ({ ...child, key })
