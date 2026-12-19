// INTEGRATION: replace with @tutor/domain & @tutor/core exports after merging lane/core
import { Schema } from "effect"

/**
 * Where a learner's data lives: `g` for the global namespace, `e` for the EU jurisdiction.
 * Lane 2 adds this to `Principal` in `@tutor/core`.
 */
export const Jurisdiction = Schema.Literals(["g", "e"])
export type Jurisdiction = typeof Jurisdiction.Type
