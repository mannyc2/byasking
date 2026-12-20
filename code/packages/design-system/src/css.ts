/**
 * Turns the tokens into CSS custom properties, and holds the web
 * primitives' stylesheet. Every primitive is one `p-` class; options are data
 * attributes or `--` properties set inline, so no class changes with state.
 *
 *   <html data-theme="light">   (light when absent; "dark" on request; "system" follows the system)
 */
import { gridMins } from "./options/layout.ts"
import { fieldsCss } from "./styles/fields.ts"
import { overlayCss } from "./styles/overlay.ts"
import { plotCss } from "./styles/plot.ts"
import { readingCss } from "./styles/reading.ts"
import { stageCss } from "./styles/stage.ts"
import {
  font,
  inkAt,
  type InkStrength,
  inkStrength,
  layout,
  motion,
  opacity,
  radius,
  space,
  type Theme,
  themes,
  type
} from "./tokens.ts"

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()).replace(/([a-z])(\d)/g, "$1$2")

const inkStrengths = Object.keys(inkStrength) as ReadonlyArray<InkStrength>

const themeVars = (theme: Theme): string =>
  [
    ...Object.entries(theme.neutral).map(([k, v]) => `--n-${kebab(k)}: ${v};`),
    ...inkStrengths.map((k) => `--ink-${k}: ${inkAt(theme, k)};`),
    ...Object.entries(theme.signal).flatMap(([k, hue]) =>
      Object.entries(hue as Record<string, string>).map(([part, v]) => `--sig-${kebab(k)}-${part}: ${v};`)
    ),
    `color-scheme: ${theme.name};`
  ].join("\n  ")

const staticVars = (): string =>
  [
    ...Object.entries(font).map(([k, v]) => `--font-${k}: ${v};`),
    ...Object.entries(type).map(
      ([k, [size, lh, weight, face]]) => `--t-${kebab(k)}: ${weight} ${size}px/${lh} var(--font-${face});`
    ),
    ...Object.entries(space).map(([k, v]) => `--sp-${k}: ${v}px;`),
    ...Object.entries(radius).map(([k, v]) => `--r-${k}: ${v}px;`),
    ...Object.entries(opacity).map(([k, v]) => `--o-${k}: ${v};`),
    ...Object.entries(motion.duration).map(([k, v]) => `--d-${k}: ${v}ms;`),
    `--ease: ${motion.ease};`,
    `--measure: ${layout.measure}em;`,
    `--page-max: ${layout.pageMax}px;`,
    `--touch: ${layout.touchTarget}px;`
  ].join("\n  ")

/** The token layer. Light by default; dark on request, or by the system's setting under `data-theme="system"` (decision 4). */
export const tokensCss = (): string => `/* Socratic tutor tokens v0.2. Generated from src/tokens.ts; do not edit. */
:root, [data-theme="light"] {
  ${themeVars(themes.light)}
}
[data-theme="dark"] {
  ${themeVars(themes.dark)}
}
@media (prefers-color-scheme: dark) {
  [data-theme="system"] {
  ${themeVars(themes.dark)}
  }
}
:root {
  ${staticVars()}
}
@media (prefers-reduced-motion: reduce) {
  :root { --d-quick: 0ms; --d-base: 0ms; --d-reveal: 0ms; --d-scene: 0ms; }
}
`

const signalKinds = ["link1", "link2", "link3", "agree", "conflict", "attention", "own"] as const

/** Maps a signal attribute onto three local properties every primitive reads. */
const hueSelectors = signalKinds
  .map(
    (k) =>
      `[data-link="${k}"], [data-state="${k}"] { --hue-fill: var(--sig-${k}-fill); --hue-line: var(--sig-${k}-line); --hue-text: var(--sig-${k}-text); }`
  )
  .join("\n")

const spaceKeys = Object.keys(space)
const optionSelectors = [
  ...spaceKeys.map(
    (k) =>
      `[data-gap="${k}"] { --gap: var(--sp-${k}); } [data-pad="${k}"] { --pad: var(--sp-${k}); } [data-space="${k}"] { --space: var(--sp-${k}); }`
  ),
  ...Object.keys(radius).map((k) => `[data-radius="${k}"] { --radius: var(--r-${k}); }`),
  ...Object.entries({
    start: "flex-start",
    center: "center",
    end: "flex-end",
    stretch: "stretch",
    baseline: "baseline"
  }).map(([k, v]) => `[data-align="${k}"] { --align: ${v}; }`),
  ...Object.entries({ start: "flex-start", center: "center", end: "flex-end", between: "space-between" }).map(
    ([k, v]) => `[data-justify="${k}"] { --justify: ${v}; }`
  ),
  ...gridMins.map((m) => `[data-min="${m}"] { --min: ${m}px; }`),
  ...[2, 3, 4].map((n) => `[data-cols="${n}"] { --cols: ${n}; }`)
].join("\n")

export const primitivesCss = `/* Socratic tutor primitives v0.2 */
/* Custom properties inherit, so a primitive clears its own options first. Otherwise a row inside another takes that one's. */
.p-stack, .p-row, .p-grid { --gap: initial; --align: initial; --justify: initial; --min: initial; }
.p-box { --pad: initial; --radius: initial; }
.p-divider { --space: initial; }
${optionSelectors}
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; background: var(--n-ground); color: var(--n-text); font: var(--t-body); -webkit-font-smoothing: antialiased; }
:focus-visible { outline: 2px solid var(--n-focus); outline-offset: 2px; }

/* ---- layout ---------------------------------------------------------- */
.p-stack { display: flex; flex-direction: column; gap: var(--gap, 0); align-items: var(--align, stretch); min-width: 0; }
.p-row { display: flex; flex-direction: row; gap: var(--gap, 0); align-items: var(--align, center); justify-content: var(--justify, flex-start); min-width: 0; }
.p-row[data-wrap] { flex-wrap: wrap; }
.p-row > *, .p-stack > * { min-width: 0; }
.p-grid { display: grid; gap: var(--gap, 0); grid-template-columns: repeat(auto-fill, minmax(min(var(--min, 240px), 100%), 1fr)); }
.p-grid[data-cols] { grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); }
.p-grow { flex: 1 1 0; }
.p-box { padding: var(--pad, 0); border-radius: var(--radius, 0); }
.p-box[data-surface="surface"] { background: var(--n-surface); }
.p-box[data-surface="sunken"] { background: var(--n-sunken); }
.p-box[data-surface="ground"] { background: var(--n-ground); }
.p-box[data-line] { border: 1px solid var(--n-line); }
.p-box[data-measure] { max-width: var(--measure); }
.p-divider { border: 0; border-top: 1px solid var(--n-line); margin: var(--space, 0) 0; width: 100%; }
.p-divider[data-axis="vertical"] { border-top: 0; border-left: 1px solid var(--n-line); margin: 0 var(--space, 0); width: auto; align-self: stretch; }

/* ---- text ------------------------------------------------------------ */
.p-text { margin: 0; font: var(--t-body); color: var(--n-text); }
${Object.keys(type)
  .map((k) => `.p-text[data-role="${k}"] { font: var(--t-${kebab(k)}); }`)
  .join("\n")}
.p-text[data-role="reading"] { max-width: var(--measure); }
.p-text[data-role="title"], .p-text[data-role="heading"] { letter-spacing: -0.01em; text-wrap: balance; }
.p-text[data-tone="quiet"] { color: var(--n-text-quiet); }
.p-text[data-tone="muted"] { color: var(--n-text-muted); }
.p-text[data-nowrap] { white-space: nowrap; }
.p-text[data-numeric] { font-variant-numeric: tabular-nums; }

/* ---- action ---------------------------------------------------------- */
.p-press { display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); min-height: var(--touch); padding: 0 var(--sp-4); font: var(--t-label); border-radius: var(--r-2); border: 1px solid transparent; background: transparent; color: var(--n-text); cursor: pointer; white-space: nowrap; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease); }
.p-press[data-size="small"] { min-height: 36px; padding: 0 var(--sp-3); font: var(--t-small); font-weight: 500; }
.p-press[data-emphasis="primary"] { background: var(--n-action); color: var(--n-on-action); }
.p-press[data-emphasis="primary"]:hover:not([data-disabled]) { background: color-mix(in srgb, var(--n-action) 86%, var(--n-ground)); }
.p-press[data-emphasis="danger"] { background: var(--n-danger); color: var(--n-on-danger); }
.p-press[data-emphasis="danger"]:hover:not([data-disabled]) { background: color-mix(in srgb, var(--n-danger) 86%, var(--n-ground)); }
.p-press[data-emphasis="plain"] { border-color: var(--n-line-strong); }
.p-press[data-emphasis="plain"]:hover:not([data-disabled]) { background: var(--n-sunken); }
.p-press[data-emphasis="bare"] { padding: 0 var(--sp-2); color: var(--n-text-quiet); }
.p-press[data-emphasis="bare"]:hover:not([data-disabled]) { color: var(--n-text); background: var(--n-sunken); }
.p-press[data-disabled] { opacity: var(--o-disabled); cursor: not-allowed; }
.p-press[data-pressed] { border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }
.p-press[data-icon-only] { width: var(--touch); padding: 0; }
.p-press[data-icon-only][data-size="small"] { width: 36px; }
${fieldsCss}
/* ---- signals --------------------------------------------------------- */
${hueSelectors}
/* Browsers paint <mark> yellow, which here only means "look here". */
.p-mark { background: none; color: inherit; border-radius: 2px; transition: background-color var(--d-reveal) var(--ease), text-decoration-color var(--d-reveal) var(--ease); }
.p-mark[data-link] { text-decoration: underline; text-decoration-color: var(--hue-line); text-decoration-thickness: 2px; text-underline-offset: 0.22em; text-decoration-skip-ink: auto; }
.p-mark[data-state="attention"] { background: var(--hue-fill); box-shadow: 0 0 0 2px var(--hue-fill); }
.p-mark[data-state="conflict"] { text-decoration: line-through; text-decoration-color: var(--hue-line); text-decoration-thickness: 2px; }
.p-mark[data-state="agree"] { text-decoration: underline double; text-decoration-color: var(--hue-line); text-underline-offset: 0.22em; }
.p-mark[data-state="own"] { text-decoration: underline dashed; text-decoration-color: var(--hue-line); text-decoration-thickness: 2px; text-underline-offset: 0.22em; }
button.p-mark { font: inherit; border: 0; padding: 0; cursor: pointer; }

${stageCss}${plotCss}${readingCss}${overlayCss}.p-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
`

/** Tokens and element defaults for sandboxed artifacts, which can't see the app's CSS. */
export const artifactCss = (): string => `${tokensCss()}
${primitivesCss}
h1 { font: var(--t-title); margin: 0 0 var(--sp-4); }
h2 { font: var(--t-heading); margin: var(--sp-8) 0 var(--sp-3); }
h3 { font: var(--t-subheading); margin: var(--sp-6) 0 var(--sp-2); }
p { max-width: var(--measure); }
code, pre { font: var(--t-code); }
a { color: var(--n-text); text-decoration-color: var(--n-line-strong); text-underline-offset: 3px; }
a:hover { text-decoration-color: currentColor; }
`
