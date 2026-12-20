import { type Theme, themes } from "@tutor/design-system/tokens"

const channel = (c: number) => {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

const parseHex = (hex: string): readonly [number, number, number] | undefined => {
  const match = /^#([0-9a-f]{6})$/i.exec(hex)
  const digits = match?.[1]
  if (digits === undefined) return undefined
  const n = Number.parseInt(digits, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const luminance = ([r, g, b]: readonly [number, number, number]) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

/** WCAG 2.1 contrast ratio between two #rrggbb hex strings. */
export const contrast = (a: string, b: string): number | undefined => {
  const pa = parseHex(a)
  const pb = parseHex(b)
  if (pa === undefined || pb === undefined) return undefined
  const la = luminance(pa)
  const lb = luminance(pb)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

export interface ContrastCheck {
  readonly theme: Theme["name"]
  readonly label: string
  readonly fg: string
  readonly bg: string
  readonly minimum: number
  readonly ratio: number
  readonly pass: boolean
}

const pairsForTheme = (t: Theme): ReadonlyArray<readonly [string, string, string, number]> => {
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
    // INTEGRATION: raise Control outline threshold from 1.9 to 3.0 (or import @tutor/design-system/contrast) after merging fix/design-ui
    ["Control outline on surface", n.lineStrong, n.surface, 1.9],
    ["Focus ring on ground", n.focus, n.ground, 3],
    ...(["link1", "link2", "link3", "agree", "conflict", "attention", "own"] as const).flatMap((k) => [
      [`${k} text on fill`, n.text, s[k].fill, 4.5] as const,
      [`${k} text on surface`, s[k].text, n.surface, 4.5] as const,
      [`${k} line on surface`, s[k].line, n.surface, 3] as const
    ])
  ]
}

export const allContrastChecks = (): ReadonlyArray<ContrastCheck> =>
  Object.values(themes).flatMap((theme) =>
    pairsForTheme(theme).map(([label, fg, bg, minimum]) => {
      const ratio = contrast(fg, bg) ?? 0
      return { theme: theme.name, label, fg, bg, minimum, ratio, pass: ratio >= minimum }
    })
  )
