import { describe, expect, it } from "@effect/vitest"
import { contrastFailures, contrastPairs, contrastRatio } from "../src/contrast.ts"
import { dark, light, opacity, themes } from "../src/tokens.ts"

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

  it("keeps the words of a dimmed part readable on every ground", () => {
    const blend = (fore: string, back: string) =>
      `#${[1, 3, 5]
        .map((i) => {
          const [f, b] = [fore, back].map((hex) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number]
          return Math.round(f * opacity.dimmed + b * (1 - opacity.dimmed))
            .toString(16)
            .padStart(2, "0")
        })
        .join("")}`
    for (const { neutral } of [light, dark]) {
      for (const back of [neutral.ground, neutral.surface, neutral.sunken]) {
        expect(contrastRatio(blend(neutral.text, back), back)).toBeGreaterThanOrEqual(4.5)
      }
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
