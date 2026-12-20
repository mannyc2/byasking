import { describe, expect, it } from "@effect/vitest"
import { contrastFailures, contrastPairs, contrastRatio } from "../src/contrast.ts"
import { dark, light, themes } from "../src/tokens.ts"

describe("contrast", () => {
  it("measures the ratio WCAG defines", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5)
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5)
    expect(contrastRatio("#777777", "#777777")).toBe(1)
    // The grey that just passes AA on white.
    expect(contrastRatio("#767676", "#FFFFFF")).toBeGreaterThanOrEqual(4.5)
  })

  it.each(Object.values(themes))("passes every pair in the $name theme", (theme) => {
    expect(contrastFailures(theme)).toEqual([])
  })

  it("checks the pairs that matter on both themes", () => {
    for (const theme of [light, dark]) {
      const names = contrastPairs(theme).map((pair) => `${pair.name} ${pair.minimum}`)
      expect(names).toEqual(
        expect.arrayContaining([
          "text on surface 4.5",
          "text on sunken 4.5",
          "focus on surface 3",
          "lineStrong on surface 3",
          "lineStrong on ground 3",
          "own text on surface 4.5",
          "own line on surface 3",
          "surface on action 3"
        ])
      )
    }
  })

  it("keeps a control's edge at 3:1 on the page and on a panel (WCAG 1.4.11)", () => {
    for (const theme of [light, dark]) {
      const { ground, lineStrong, surface } = theme.neutral
      expect(contrastRatio(lineStrong, surface)).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(lineStrong, ground)).toBeGreaterThanOrEqual(3)
    }
  })
})
