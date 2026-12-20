/** Three lessons that use the whole of it, for the gallery and the tests. */
import { fibonacci } from "./examples/python.ts"
import { hardestSkills } from "./examples/sql.ts"
import { callbackToEffect } from "./examples/typescript.ts"

export { callbackToEffect, fibonacci, hardestSkills }

export const morphExamples = { typescript: callbackToEffect, python: fibonacci, sql: hardestSkills } as const
