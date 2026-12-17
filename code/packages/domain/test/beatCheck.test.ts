import { describe, expect, it } from "vitest"
import { stepAt, wordsOf } from "../src/beatCheck.ts"

describe("the text clock", () => {
  const cues = [{ caption: 0, word: 2, step: 1 }, { caption: 1, word: 0, step: 2 }]

  it("reaches a cue's step once its word is out, and never goes back", () => {
    expect(stepAt(cues, 0, 2)).toBe(0)
    expect(stepAt(cues, 0, 3)).toBe(1)
    expect(stepAt(cues, 1, 0)).toBe(1)
    expect(stepAt(cues, 1, 1)).toBe(2)
    expect(stepAt(cues, 2, 0)).toBe(2)
  })

  it("counts words as the clock does", () => {
    expect(wordsOf("  Meno  says inquiry\nis impossible. ")).toEqual(["Meno", "says", "inquiry", "is", "impossible."])
  })
})
