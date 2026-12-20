import { MENO_1 } from "./meno1.ts"
import { MENO_2 } from "./meno2.ts"

/**
 * Plato's Meno, 70a to 86c, in Benjamin Jowett's translation: Project Gutenberg's ebook 1643, word for word. Gutenberg
 * leaves Stephanus's sections out; they are put back where Burnet's Greek has them. Page 70 has only a to c, and the
 * text stops where 86d begins, in the middle of Meno's sentence. Public domain everywhere: Jowett died in 1893.
 */
export const MENO_70A_86C: string = [MENO_1, MENO_2].join("\n\n")
