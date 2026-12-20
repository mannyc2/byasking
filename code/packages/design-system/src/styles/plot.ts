/** Charts and graphs. */
export const plotCss = `/* ---- charts and graphs ------------------------------------------------ */
.p-plot { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 6px; font: var(--t-small); color: var(--n-text-muted); }
.p-plot[data-now] { padding-top: 24px; }
.p-plot-area { position: relative; grid-column: 1; border-bottom: 1px solid var(--ink-grid); }
.p-plot-line { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.p-plot-line > path { fill: none; stroke: var(--n-action); stroke-width: 2.5px; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.p-plot-area { background-image: linear-gradient(var(--ink-grid) 1px, transparent 1px); background-size: 100% 25%; }
.p-plot-target { position: absolute; left: 0; right: 0; border-top: 1px solid var(--n-line-strong); }
.p-plot-side > span { position: relative; display: block; white-space: nowrap; transform: translateY(-50%); }
.p-plot-now { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--n-text); }
.p-plot-now > span { position: absolute; bottom: 100%; left: 0; padding-bottom: 2px; white-space: nowrap; color: var(--n-text); transform: translateX(-50%); }
.p-plot-now[data-side="start"] > span { transform: translateX(-1px); }
.p-plot-now[data-side="end"] > span { transform: translateX(-100%); }
.p-plot-mark { position: absolute; width: 12px; height: 12px; border-radius: 50%; background: var(--n-action); border: 2px solid var(--n-action); box-shadow: 0 0 0 2px var(--n-surface); transform: translate(-50%, -50%); }
.p-plot-mark[data-form="ring"] { background: var(--n-surface); }
.p-plot-mark[data-attention] { background: var(--sig-attention-line); border-color: var(--sig-attention-line); }
.p-plot-mark[data-form="ring"][data-attention] { background: var(--n-surface); }
.p-plot-ticks { position: relative; grid-column: 1; height: 24px; }
.p-plot-ticks > span { position: absolute; top: var(--sp-1); white-space: nowrap; transform: translateX(-50%); }
.p-plot-ticks > span[data-side="start"] { transform: none; }
.p-plot-ticks > span[data-side="end"] { transform: translateX(-100%); }
.p-bars { list-style: none; display: flex; gap: 2px; margin: 0; padding: 0; }
.p-bars > li { flex: 1; min-width: 0; }
.p-bar { display: block; width: 100%; padding: 0; font: var(--t-small); color: var(--n-text-muted); background: none; border: 0; }
button.p-bar { cursor: pointer; }
.p-bar-area { display: flex; align-items: flex-end; height: var(--height); padding: 0 2px; border-bottom: 1px solid var(--ink-grid); }
.p-bar-fill { flex: 1; border-radius: var(--r-1) var(--r-1) 0 0; background: color-mix(in srgb, var(--n-action) 26%, transparent); box-shadow: inset 0 2px 0 color-mix(in srgb, var(--n-action) 45%, transparent); transition: background-color var(--d-quick) var(--ease); }
.p-bar[data-current] .p-bar-fill { background: var(--n-action); box-shadow: var(--sh-shine); }
.p-bar[data-current] .p-bar-tick { color: var(--n-text); font-weight: 500; }
.p-bar-area { border-radius: var(--r-1) var(--r-1) 0 0; transition: background-color var(--d-quick) var(--ease); }
button.p-bar:hover .p-bar-area { background: var(--wash-strong); }
.p-bar[aria-pressed="true"] .p-bar-area { border-bottom: 2px solid var(--n-text); background: var(--wash-strong); }
.p-bar-tick { display: block; height: 24px; padding-top: var(--sp-1); text-align: center; white-space: nowrap; }
.p-graph-row { display: flex; align-items: stretch; }
.p-graph-cell { display: flex; min-width: 0; padding: 0 var(--sp-2); }
.p-graph-cell > .p-node { margin: auto 0; height: 100%; }
.p-graph-gap { position: relative; height: var(--gap-height); }
.p-graph-gap > svg:first-child { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.p-edge { fill: none; stroke: var(--n-line-strong); stroke-width: 1.5px; vector-effect: non-scaling-stroke; transition: stroke var(--d-reveal) var(--ease); }
.p-edge[data-link], .p-edge[data-state] { stroke: var(--hue-line); stroke-width: 3px; }
.p-edge[data-state="own"] { stroke-dasharray: 6 4; }
.p-edge-through { margin: 0 auto; width: 0; border-left: 1.5px solid var(--n-line-strong); }
.p-edge-through[data-link], .p-edge-through[data-state] { border-left: 3px solid var(--hue-line); }
.p-edge-through[data-state="own"] { border-left-style: dashed; }
.p-edge-against { position: absolute; top: 50%; width: 16px; border-top: 2px solid var(--sig-conflict-line); transform: translate(-50%, -50%) rotate(-30deg); }
.p-edge-arrow { position: absolute; bottom: 0; width: 10px; height: 6px; transform: translateX(-50%); fill: none; stroke: var(--n-text-muted); stroke-width: 1.5px; stroke-linecap: round; stroke-linejoin: round; }

`
