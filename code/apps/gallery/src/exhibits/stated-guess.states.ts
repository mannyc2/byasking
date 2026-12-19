import { type StatedGuessModel } from "../components/StatedGuess.logic.ts"

/** The component as each of the exhibit's states leaves it. */
export const modelForState = (state: string, reading: string): StatedGuessModel => {
  switch (state) {
    case "choosing":
      return { mode: "choosing", shown: reading, previous: null, saving: false, error: null }
    case "why":
      return { mode: "why", shown: reading, previous: null, saving: false, error: null }
    case "changed":
      return {
        mode: "stated",
        shown: reading === "half" ? "knowing" : reading,
        previous: "half",
        saving: false,
        error: null
      }
    case "error":
      return {
        mode: "stated",
        shown: reading,
        previous: null,
        saving: false,
        error: "Could not save your correction. Try again."
      }
    default:
      return { mode: "stated", shown: reading, previous: null, saving: false, error: null }
  }
}
