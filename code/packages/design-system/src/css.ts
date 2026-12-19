/**
 * Turns the tokens into CSS custom properties, and holds the web
 * primitives' stylesheet. Every primitive is one `p-` class; options are data
 * attributes or `--` properties set inline, so no class changes with state.
 *
 *   <html data-theme="light">   (or "dark"; follows the system when absent)
 */
import { gridMins } from "./options/layout.ts"
import { font, layout, motion, opacity, radius, space, type Theme, themes, type } from "./tokens.ts"

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()).replace(/([a-z])(\d)/g, "$1$2")

const themeVars = (theme: Theme): string =>
  [
    ...Object.entries(theme.neutral).map(([k, v]) => `--n-${kebab(k)}: ${v};`),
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

/** The token layer. Light by default, dark on request or by system setting. */
export const tokensCss = (): string => `/* Socratic tutor tokens v0.2. Generated from src/tokens.ts; do not edit. */
:root, [data-theme="light"] {
  ${themeVars(themes.light)}
}
[data-theme="dark"] {
  ${themeVars(themes.dark)}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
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
.p-press[data-emphasis="primary"]:hover { background: color-mix(in srgb, var(--n-action) 86%, var(--n-ground)); }
.p-press[data-emphasis="danger"] { background: var(--n-danger); color: var(--n-on-danger); }
.p-press[data-emphasis="danger"]:hover { background: color-mix(in srgb, var(--n-danger) 86%, var(--n-ground)); }
.p-press[data-emphasis="plain"] { border-color: var(--n-line-strong); }
.p-press[data-emphasis="plain"]:hover { background: var(--n-sunken); }
.p-press[data-emphasis="bare"] { padding: 0 var(--sp-2); color: var(--n-text-quiet); }
.p-press[data-emphasis="bare"]:hover { color: var(--n-text); background: var(--n-sunken); }
.p-press[data-disabled] { opacity: var(--o-disabled); cursor: not-allowed; }
.p-press[data-pressed] { border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }
.p-input { width: 100%; min-height: var(--touch); padding: 0 var(--sp-3); font: var(--t-body); color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); }
.p-input::placeholder { color: var(--n-text-muted); }
.p-input:focus { outline: 2px solid var(--n-focus); outline-offset: -1px; border-color: transparent; }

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

/* ---- stage ----------------------------------------------------------- */
.p-scene { position: relative; background: var(--n-surface); border: 1px solid var(--n-line); border-radius: var(--r-3); padding: var(--sp-8); min-height: 320px; display: flex; flex-direction: column; gap: var(--sp-6); }
.p-scene-bar { display: flex; align-items: center; gap: var(--sp-3); font: var(--t-small); color: var(--n-text-muted); }
.p-scene-body { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: var(--sp-5); }
.p-node { --halo: var(--n-surface); display: block; width: 100%; text-align: left; font: 400 17px/1.4 var(--font-ui); color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); padding: var(--sp-3) var(--sp-4); transition: opacity var(--d-reveal) var(--ease), border-color var(--d-reveal) var(--ease), background-color var(--d-reveal) var(--ease), box-shadow var(--d-reveal) var(--ease); }
.p-node[data-role="reading"] { font: var(--t-reading); font-size: 18px; }
.p-node[data-link] { background: var(--hue-fill); border: 2px solid var(--hue-line); padding: calc(var(--sp-3) - 1px) calc(var(--sp-4) - 1px); }
.p-node[data-state="agree"] { --halo: var(--sig-agree-fill); position: relative; border: 2px solid var(--sig-agree-line); box-shadow: 0 0 0 3px var(--halo); padding: calc(var(--sp-3) - 1px) calc(var(--sp-4) - 1px); }
.p-node[data-state="agree"]::after { content: "\\2713"; position: absolute; top: -9px; right: -9px; width: 18px; height: 18px; border-radius: 50%; background: var(--sig-agree-line); color: var(--n-surface); font: 700 12px/18px var(--font-ui); text-align: center; }
.p-node[data-state="conflict"] { text-decoration: line-through; text-decoration-color: var(--sig-conflict-line); text-decoration-thickness: 2px; }
.p-node[data-state="attention"] { background: var(--sig-attention-fill); }
.p-node[data-state="own"] { border: 2px dashed var(--sig-own-line); padding: calc(var(--sp-3) - 1px) calc(var(--sp-4) - 1px); }
/* Outside the node's own outline, which belongs to its signal. */
.p-node[data-selected] { box-shadow: 0 0 0 3px var(--halo), 0 0 0 5px var(--n-text); }
.p-node[data-selected]:focus-visible { outline-offset: 5px; }
button.p-node { cursor: pointer; }
button.p-node:not([data-link], [data-state]):hover { border-color: var(--n-text-quiet); }
.p-node[data-dimmed], .p-code-line[data-dimmed] { opacity: var(--o-dimmed); }
.p-join { position: relative; height: var(--sp-6); margin: 0 calc(100% / var(--count, 3) / 2); border: 1px solid var(--n-line-strong); border-top: 0; border-radius: 0 0 var(--r-1) var(--r-1); }
.p-join::after { content: ""; position: absolute; left: 50%; bottom: calc(-1 * var(--sp-4) - 1px); height: var(--sp-4); border-left: 1px solid var(--n-line-strong); }
.p-track { list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--sp-3); position: relative; }
.p-track::before { content: ""; position: absolute; left: 0; right: 0; top: 7px; border-top: 1px solid var(--n-line-strong); }
.p-track[data-axis="vertical"] { grid-auto-flow: row; grid-auto-rows: auto; }
.p-track[data-axis="vertical"]::before { left: 7px; right: auto; top: 0; bottom: 0; border-top: 0; border-left: 1px solid var(--n-line-strong); }
.p-point { position: relative; display: flex; flex-direction: column; gap: var(--sp-2); padding-top: var(--sp-6); }
.p-point[data-axis="vertical"] { padding: 0 0 0 var(--sp-8); }
.p-point::before { content: ""; position: absolute; left: 0; top: 0; width: 15px; height: 15px; border-radius: 50%; background: var(--n-surface); border: 2px solid var(--n-line-strong); }
.p-point[data-link]::before, .p-point[data-state]::before { background: var(--hue-fill); border-color: var(--hue-line); }
.p-point[data-state="own"]::before { background: var(--n-surface); border-style: dashed; }
.p-code { margin: 0; font: var(--t-code); background: var(--n-sunken); border-radius: var(--r-2); padding: var(--sp-4) 0; overflow-x: auto; }
.p-code-line { display: block; font: inherit; padding: 0 var(--sp-4) 0 calc(var(--sp-4) + 3ch); position: relative; white-space: pre; transition: background-color var(--d-reveal) var(--ease), opacity var(--d-reveal) var(--ease); }
.p-code-line::before { content: attr(data-number); position: absolute; left: var(--sp-3); width: 2ch; text-align: right; color: var(--n-text-muted); }
.p-code-line[data-link], .p-code-line[data-state] { background: var(--hue-fill); box-shadow: inset 3px 0 0 var(--hue-line); }
.p-code-line[data-state="own"] { background: none; box-shadow: none; outline: 2px dashed var(--hue-line); outline-offset: -2px; }
.p-code-line[data-state="conflict"] { text-decoration: line-through; text-decoration-color: var(--sig-conflict-line); }
.p-tok[data-kind="keyword"] { font-weight: 500; }
.p-tok[data-kind="string"] { color: var(--n-text-quiet); }
.p-tok[data-kind="comment"] { color: var(--n-text-muted); font-style: italic; }
.p-tok[data-kind="name"] { color: var(--n-text); }
/* ---- session --------------------------------------------------------- */
.p-caption { margin: 0 auto; max-width: var(--measure); text-align: center; font: var(--t-reading); font-size: 22px; line-height: 1.55; color: var(--n-text); text-wrap: pretty; }
.p-caption[data-ask] { font-weight: 600; line-height: 1.45; text-wrap: balance; }
.p-guess { margin: var(--sp-2) 0 0; display: flex; flex-wrap: wrap; gap: var(--sp-1) var(--sp-3); align-items: baseline; font: var(--t-small); color: var(--n-text-quiet); }
.p-guess-change { font: inherit; font-weight: 500; color: var(--n-action); background: none; border: 0; padding: var(--sp-1) 0; cursor: pointer; text-decoration: underline; text-decoration-color: var(--n-line-strong); text-underline-offset: 3px; }
.p-guess-change:hover { text-decoration-color: currentColor; }
.p-item { position: relative; }
.p-item-actions { position: absolute; top: var(--sp-2); right: var(--sp-2); }
.p-item-trigger { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; font: 700 15px/1 var(--font-ui); letter-spacing: 0.05em; color: var(--n-text-quiet); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); cursor: pointer; opacity: 0; transition: opacity var(--d-quick) var(--ease); }
.p-item:hover .p-item-trigger, .p-item:focus-within .p-item-trigger, .p-item[data-open] .p-item-trigger, .p-item-trigger[data-popup-open] { opacity: 1; }
.p-item-trigger:hover { color: var(--n-text); }
@media (hover: none) { .p-item-trigger { opacity: 1; } }
.p-item > .p-node { padding-right: calc(var(--sp-4) + 36px); }
.p-menu-positioner { margin: 0; padding: 0; border: 0; background: transparent; overflow: visible; color: inherit; }
.p-menu { min-width: 232px; padding: var(--sp-1) 0; background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); box-shadow: 0 6px 20px color-mix(in srgb, var(--n-text) 12%, transparent); outline: none; }
.p-menu-item { padding: var(--sp-2) var(--sp-4); font: var(--t-body); font-size: 15px; color: var(--n-text); cursor: pointer; outline: none; }
.p-menu-item[data-highlighted] { background: var(--n-sunken); }
.p-dots { list-style: none; margin: 0; padding: 0; display: flex; justify-content: space-between; align-items: center; position: relative; width: 100%; max-width: 360px; }
.p-dots::before { content: ""; position: absolute; left: 6px; right: 6px; top: 50%; border-top: 1.5px solid var(--n-line-strong); }
.p-dots > li { position: relative; display: grid; place-items: center; }
.p-dot { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; background: none; border: 0; cursor: pointer; }
.p-dot::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--n-surface); border: 1.5px solid var(--n-line-strong); transition: width var(--d-quick) var(--ease), height var(--d-quick) var(--ease), background-color var(--d-quick) var(--ease); }
.p-dot[data-state]::before { background: var(--n-action); border-color: var(--n-action); }
.p-dot[data-state="current"]::before { width: 14px; height: 14px; }
.p-dot:hover::before { border-color: var(--n-text); }
.p-askbar { display: flex; gap: var(--sp-3); align-items: center; width: 100%; max-width: 760px; }
.p-askbar > .p-input { flex: 1 1 auto; }
@media (max-width: 640px) {
  .p-caption { font-size: 17px; }
  .p-dots { max-width: none; }
}
.p-word { transition: color var(--d-reveal) var(--ease); }
.p-word[data-state="waiting"] { color: var(--n-text-waiting); }
.p-word[data-state="current"] { color: var(--n-text); }
.p-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
`

/** Tokens and element defaults for sandboxed artifacts, which can't see the app's CSS. */
export const artifactCss = (): string => `${tokensCss()}
${primitivesCss}
h1 { font: var(--t-title); margin: 0 0 var(--sp-4); }
h2 { font: var(--t-heading); margin: var(--sp-8) 0 var(--sp-3); }
h3 { font: var(--t-subheading); margin: var(--sp-6) 0 var(--sp-2); }
p { max-width: var(--measure); }
code, pre { font: var(--t-code); }
a { color: var(--sig-link1-text); }
`
