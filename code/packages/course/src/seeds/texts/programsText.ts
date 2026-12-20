import { PROGRAMS_1 } from "./programs1.ts"
import { PROGRAMS_2 } from "./programs2.ts"

/**
 * Programs and Processes: an original essay on the substitution model, recursion and iteration, procedures as values,
 * closures and the Y combinator, written for this catalogue and dedicated to the public domain (CC0). Markdown, with
 * Scheme in fenced blocks.
 */
export const PROGRAMS_AND_PROCESSES: string = [PROGRAMS_1, PROGRAMS_2].map((part) => part.trim()).join("\n\n")
