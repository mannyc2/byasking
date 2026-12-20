/** The stage's parts, and the words on the text clock. */
export const stageCss = `/* ---- stage ----------------------------------------------------------- */
/*
 * The stage is a drafting board: a folio that stands off the page, with a faint dot grid under the picture. The grid
 * fades in below the title and out towards the foot, so the title and the tutor's words sit on clean paper.
 */
.p-scene { position: relative; background-color: var(--n-surface); background-image: linear-gradient(to bottom, var(--n-surface) 0, transparent 96px, transparent 35%, var(--n-surface) 88%), radial-gradient(circle, color-mix(in srgb, var(--n-text) 9%, transparent) 1px, transparent 1.25px); background-size: 100% 100%, 20px 20px; background-position: 0 0, 9px 9px; border: 1px solid var(--n-line); border-radius: var(--r-3); box-shadow: var(--sh-edge), var(--sh-stage); padding: var(--sp-8); min-height: 320px; display: flex; flex-direction: column; gap: var(--sp-6); }
.p-scene[data-size="compact"] { min-height: 0; padding: var(--sp-5); box-shadow: var(--sh-edge), var(--sh-sm); }
.p-scene-bar { display: flex; align-items: center; gap: var(--sp-3); font: var(--t-small); color: var(--n-text-muted); }
/* The folio's title block: a hairline under it, on clean paper. */
.p-scene > .p-scene-bar:first-child { min-height: 32px; padding-bottom: var(--sp-3); border-bottom: 1px solid var(--n-line); }
.p-scene-body { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: var(--sp-5); }
/*
 * A node is a card on the board. Its shadow is two layers: the outline its signal draws (\`--halo\` and the ring of
 * what's selected) and \`--rise\`, how far it stands off the board, so one can change without undoing the other.
 */
.p-node { --halo: var(--n-surface); --rise: var(--sh-xs); display: block; width: 100%; text-align: left; font: 400 17px/1.4 var(--font-ui); color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); padding: var(--sp-3) var(--sp-4); box-shadow: var(--rise); transition: opacity var(--d-reveal) var(--ease), color var(--d-reveal) var(--ease), border-color var(--d-reveal) var(--ease), background-color var(--d-reveal) var(--ease), box-shadow var(--d-base) var(--ease), transform var(--d-base) var(--ease); }
.p-node[data-role="reading"] { font: var(--t-reading); font-size: 18px; }
.p-node[data-link] { background: var(--hue-fill); border: 2px solid var(--hue-line); padding: calc(var(--sp-3) - 1px) calc(var(--sp-4) - 1px); }
.p-node[data-state="agree"] { --halo: var(--sig-agree-fill); position: relative; border: 2px solid var(--sig-agree-line); box-shadow: 0 0 0 3px var(--halo), var(--rise); padding: calc(var(--sp-3) - 1px) calc(var(--sp-4) - 1px); }
.p-node[data-state="agree"]::after { content: "\\2713"; position: absolute; top: -10px; right: -10px; width: 20px; height: 20px; border-radius: 50%; background: var(--sig-agree-line); color: var(--n-surface); font: 700 12px/20px var(--font-ui); text-align: center; box-shadow: 0 0 0 2px var(--n-surface), var(--sh-xs); }
.p-node[data-state="conflict"] { text-decoration: line-through; text-decoration-color: var(--sig-conflict-line); text-decoration-thickness: 2px; }
.p-node[data-state="attention"] { background: var(--sig-attention-fill); border-color: color-mix(in srgb, var(--sig-attention-line) 55%, var(--n-line-strong)); }
/* The learner's own is never filled, even when it is also one of the linked ideas (decision 23). It's pencil on the board, so it casts no shadow. */
.p-node[data-state="own"] { --rise: 0 0 #0000; background: var(--n-surface); border: 2px dashed var(--sig-own-line); padding: calc(var(--sp-3) - 1px) calc(var(--sp-4) - 1px); }
/* Outside the node's own outline, which belongs to its signal. */
.p-node[data-selected] { box-shadow: 0 0 0 3px var(--halo), 0 0 0 5px var(--n-text), var(--rise); }
.p-node[data-selected]:focus-visible { outline-offset: 5px; }
button.p-node { cursor: pointer; }
button.p-node:hover { --rise: var(--sh-md); transform: translateY(var(--lift)); }
button.p-node:not([data-link], [data-state]):hover { border-color: var(--n-text-quiet); }
button.p-node:active { --rise: var(--sh-xs); transform: none; transition-duration: var(--d-quick); }
.p-node[data-dimmed], .p-code-line[data-dimmed] { opacity: var(--o-dimmed); }
/* A plain node steps back by its colours, not its opacity, so the board's grid doesn't show through its words. */
.p-node[data-dimmed]:not([data-link], [data-state]) { --rise: 0 0 #0000; opacity: 1; color: color-mix(in srgb, var(--n-text) 35%, var(--n-surface)); border-color: color-mix(in srgb, var(--n-line-strong) 35%, var(--n-surface)); }
.p-join { position: relative; height: var(--sp-6); margin: 0 calc(100% / var(--count, 3) / 2); border: 1px solid var(--n-line-strong); border-top: 0; border-radius: 0 0 var(--r-1) var(--r-1); }
.p-join::after { content: ""; position: absolute; left: 50%; bottom: calc(-1 * var(--sp-4) - 1px); height: var(--sp-4); border-left: 1px solid var(--n-line-strong); }
.p-track { list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--sp-3); position: relative; }
.p-track::before { content: ""; position: absolute; left: 0; right: 0; top: 7px; border-top: 1px solid var(--n-line-strong); }
.p-track[data-axis="vertical"] { grid-auto-flow: row; grid-auto-rows: auto; }
.p-track[data-axis="vertical"]::before { left: 7px; right: auto; top: 0; bottom: 0; border-top: 0; border-left: 1px solid var(--n-line-strong); }
.p-point { position: relative; display: flex; flex-direction: column; gap: var(--sp-2); padding-top: var(--sp-6); }
.p-point[data-axis="vertical"] { padding: 0 0 0 var(--sp-8); }
.p-point::before { content: ""; position: absolute; left: 0; top: 0; width: 15px; height: 15px; border-radius: 50%; background: var(--n-surface); border: 2px solid var(--n-line-strong); box-shadow: var(--sh-xs); transition: background-color var(--d-reveal) var(--ease), border-color var(--d-reveal) var(--ease); }
.p-point[data-link]::before, .p-point[data-state]::before { background: var(--hue-fill); border-color: var(--hue-line); }
.p-point[data-state="own"]::before { background: var(--n-surface); border-style: dashed; }
/* A recessed well. The line numbers sit in a gutter of their own, ruled off; the rule scrolls with the code. */
.p-code { --gutter: calc(var(--sp-3) + 2px + 4ch); margin: 0; font: var(--t-code); background: linear-gradient(var(--n-line), var(--n-line)) var(--gutter) 0 / 1px 100% no-repeat local, linear-gradient(var(--ink-grid), var(--ink-grid)) 0 0 / var(--gutter) 100% no-repeat local, var(--n-sunken); border: 1px solid var(--n-line); border-radius: var(--r-2); box-shadow: var(--sh-inset); padding: var(--sp-4) 0; overflow-x: auto; }
.p-code-line { display: block; font: inherit; padding: 0 var(--sp-4) 0 calc(var(--sp-5) + 4.5ch); position: relative; white-space: pre; transition: background-color var(--d-reveal) var(--ease), opacity var(--d-reveal) var(--ease); }
.p-code-line::before { content: attr(data-number); position: absolute; left: var(--sp-3); width: 3.5ch; text-align: right; color: var(--n-text-muted); }
.p-code-line[data-link], .p-code-line[data-state] { background: var(--hue-fill); box-shadow: inset 4px 0 0 var(--hue-line); }
.p-code-line[data-state="own"] { background: none; box-shadow: none; outline: 2px dashed var(--hue-line); outline-offset: -2px; }
.p-code-line[data-state="conflict"] { text-decoration: line-through; text-decoration-color: var(--sig-conflict-line); }
/* A hairline says a line can be changed. It's drawn inside, so nothing moves when a line becomes a field. */
.p-code-input { display: block; field-sizing: content; width: 100%; min-width: 100%; height: 1lh; margin: 0; padding: 0; font: inherit; color: inherit; text-decoration: inherit; background: none; border: 0; border-radius: var(--r-1); box-shadow: 0 0 0 1px var(--n-line-strong); }
.p-code-input:focus { outline: 2px solid var(--n-focus); outline-offset: 0; box-shadow: none; }
.p-tok[data-kind="keyword"] { font-weight: 500; }
.p-tok[data-kind="string"] { color: var(--n-text-quiet); }
.p-tok[data-kind="comment"] { color: var(--n-text-muted); font-style: italic; }
.p-tok[data-kind="name"] { color: var(--n-text); }
/* ---- picking and moving ----------------------------------------------- */
/* One ring runs round all that's picked, so units touch. Padding stands in for each edge that isn't drawn, so picking moves nothing. */
.p-selectable-unit { padding: calc(var(--sp-2) + 2px) var(--sp-3); border: solid transparent; border-width: 0 2px; cursor: pointer; user-select: none; }
.p-selectable-unit:hover { background: var(--wash-strong); }
.p-selectable-unit[aria-selected="true"] { background: none; border-inline-color: var(--n-text); }
.p-selectable-unit[data-first] { padding-top: var(--sp-2); border-top: 2px solid var(--n-text); border-top-left-radius: var(--r-2); border-top-right-radius: var(--r-2); }
.p-selectable-unit[data-last] { padding-bottom: var(--sp-2); border-bottom: 2px solid var(--n-text); border-bottom-left-radius: var(--r-2); border-bottom-right-radius: var(--r-2); }
.p-selectable[data-disabled] .p-selectable-unit { background: none; cursor: auto; user-select: auto; }
.p-drop { min-height: calc(var(--touch) + 2 * var(--sp-2)); padding: var(--sp-2); background: var(--n-sunken); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); box-shadow: var(--sh-inset); transition: border-color var(--d-quick) var(--ease), background-color var(--d-quick) var(--ease); }
.p-drop[data-over] { background: var(--wash); border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }
/* The pointer holds it by any part, so a finger on it moves it, not the page. */
.p-drag { position: relative; cursor: grab; user-select: none; touch-action: none; }
.p-drag[data-disabled] { cursor: auto; user-select: auto; touch-action: auto; }
.p-drag[data-held] { z-index: 1; cursor: grabbing; box-shadow: 0 0 0 3px var(--n-surface), 0 0 0 5px var(--n-text), var(--sh-lg); translate: var(--sortable-drag-x, 0) var(--sortable-drag-y, 0); }
.p-drag[data-held]:focus-visible { outline-offset: 5px; }
/* Where it would land, on the near edge of the one beside it. */
.p-drag[data-drop]::before { content: ""; position: absolute; inset: auto 0; height: 2px; background: var(--n-text); }
.p-drag[data-drop="before"]::before { top: -5px; }
.p-drag[data-drop="after"]::before { bottom: -5px; }
.p-drag[data-axis="horizontal"][data-drop]::before { inset: 0 auto; width: 2px; height: auto; }
.p-drag[data-axis="horizontal"][data-drop="before"]::before { left: -5px; }
.p-drag[data-axis="horizontal"][data-drop="after"]::before { right: -5px; }
.p-word { transition: color var(--d-quick) var(--ease); }
.p-word[data-state="waiting"] { color: var(--n-text-waiting); }
.p-word[data-state="current"] { color: var(--n-text); }

`
