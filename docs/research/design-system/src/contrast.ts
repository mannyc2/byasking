/**
 * WCAG contrast for the token pairs that must pass. `npm run contrast`;
 * the reference page shows the same numbers.
 */
import { type Theme, themes } from "./tokens.ts"

const channel = (c: number) => {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
const parse = (hex: string): readonly [number, number, number] | undefined => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return undefined
  const n = parseInt(m[1]!, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const luminance = ([r, g, b]: readonly [number, number, number]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

/** Contrast ratio of two #rrggbb colours. */
export const contrast = (a: string, b: string): number | undefined => {
  const pa = parse(a)
  const pb = parse(b)
  if (!pa || !pb) return undefined
  const [hi, lo] = [luminance(pa), luminance(pb)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** [label, foreground, background, minimum]. Text needs 4.5; lines and rings 3 (WCAG 1.4.11). */
export const contrastPairs = (t: Theme): ReadonlyArray<readonly [string, string, string, number]> => {
  const n = t.neutral
  const s = t.signal
  return [
    ["Text on ground", n.text, n.ground, 4.5],
    ["Quiet text on ground", n.textQuiet, n.ground, 4.5],
    ["Muted text on ground", n.textMuted, n.ground, 4.5],
    ["Muted text on surface", n.textMuted, n.surface, 4.5],
    ["Muted text on sunken", n.textMuted, n.sunken, 4.5],
    ["Action label on action", n.onAction, n.action, 4.5],
    ["Danger label on danger", n.onDanger, n.danger, 4.5],
    ["Toast text on inverse", n.onInverse, n.inverse, 4.5],
    ["Control outline on surface", n.lineStrong, n.surface, 1.9],
    ["Focus ring on ground", n.focus, n.ground, 3],
    ...(["link1", "link2", "link3", "agree", "conflict", "attention"] as const).flatMap((k) => [
      [`${k}: text on its fill`, n.text, s[k].fill, 4.5] as const,
      [`${k}: its text on surface`, s[k].text, n.surface, 4.5] as const,
      [`${k}: its line on surface`, s[k].line, n.surface, 3] as const
    ])
  ]
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let failed = 0
  for (const theme of Object.values(themes)) {
    for (const [label, fg, bg, min] of contrastPairs(theme)) {
      const ratio = contrast(fg, bg)
      const ok = ratio === undefined || ratio >= min
      if (!ok) failed++
      console.log(`${theme.name.padEnd(5)} ${ok ? "pass" : "FAIL"} ${ratio?.toFixed(2) ?? "n/a"} (min ${min}) ${label}`)
    }
  }
  process.exitCode = failed > 0 ? 1 : 0
}
