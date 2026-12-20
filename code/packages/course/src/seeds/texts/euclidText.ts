import { EUCLID_1 } from "./euclid1.ts"
import { EUCLID_2 } from "./euclid2.ts"

/**
 * Euclid's Elements, Book I, in Sir Thomas L. Heath's translation (Cambridge University Press, 1908; public domain),
 * as the Perseus Digital Library has it: doc Perseus:text:1999.01.0086. All definitions, postulates, common notions
 * and proposition enunciations, with Heath's full proofs of I.1, I.4, I.5, I.32 and I.47. One paragraph per line,
 * items marked [Def. I.n], [Post. n], [C.N. n] and [Prop. I.n] at the start of their first line.
 */
export const EUCLID_BOOK_I: string = [EUCLID_1, EUCLID_2].map((part) => part.trim()).join("\n\n")
