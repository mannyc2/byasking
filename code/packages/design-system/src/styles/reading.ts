/** Parts that show something: icons, meters, facts, steps, notices, commands, and what stands in while loading. */
export const readingCss = `/* ---- icon ------------------------------------------------------------ */
.p-icon { flex: none; width: 1.2em; height: 1.2em; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }

/* ---- meter ----------------------------------------------------------- */
.p-meter { display: inline-flex; align-items: center; gap: var(--sp-2); min-width: 0; }
.p-meter-track { --h: 4px; display: flex; gap: 3px; flex: none; }
.p-meter-step { position: relative; width: 14px; height: var(--h); border-radius: 1px; background: var(--ink-empty); transition: background-color var(--d-scene) var(--ease); }
.p-meter-step[data-filled] { background: var(--n-action); }
.p-meter-step[data-target]::before { content: ""; position: absolute; left: calc(50% - 1px); bottom: calc(100% + 2px); width: 2px; height: 4px; background: var(--n-text); }
.p-meter-bar { width: 72px; height: var(--h); border-radius: 1px; background: var(--ink-empty); overflow: hidden; }
.p-meter-bar > span { display: block; width: var(--filled); height: 100%; background: var(--n-action); transition: width var(--d-scene) var(--ease); }
.p-meter[data-size="full"] { display: flex; flex-direction: column; align-items: stretch; }
.p-meter[data-size="full"] .p-meter-track { --h: 6px; }
.p-meter[data-size="full"] .p-meter-step { flex: 1; width: auto; }
.p-meter[data-size="full"] .p-meter-bar { width: 100%; }
.p-meter[data-size="glyph"] .p-meter-track { --h: 8px; gap: 1px; width: 16px; }
.p-meter[data-size="glyph"] .p-meter-step { flex: 1; width: auto; }
.p-meter[data-size="glyph"] .p-meter-bar { width: 16px; }

/* ---- facts ----------------------------------------------------------- */
.p-facts { margin: 0; display: flex; flex-wrap: wrap; gap: var(--sp-3) var(--sp-8); }
.p-fact { display: flex; flex-direction: column; min-width: 0; }
.p-fact > dt { font: var(--t-small); color: var(--n-text-muted); }
.p-fact > dd { margin: 0; font: var(--t-body); color: var(--n-text); overflow-wrap: anywhere; }
.p-facts[data-layout="rows"] { display: grid; grid-template-columns: fit-content(40%) minmax(0, 1fr); gap: var(--sp-2) var(--sp-6); }
.p-facts[data-layout="rows"] > .p-fact { display: contents; }
.p-facts[data-layout="rows"] > .p-fact > dt { line-height: 24px; }

/* ---- steps ----------------------------------------------------------- */
.p-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--sp-4); }
.p-step { display: flex; align-items: flex-start; gap: var(--sp-3); font: var(--t-body); color: var(--n-text-muted); }
.p-step-mark { flex: none; display: grid; place-items: center; width: 24px; height: 24px; font: var(--t-small); font-variant-numeric: tabular-nums; border-radius: 50%; }
.p-step-words { display: flex; flex-direction: column; align-items: flex-start; gap: var(--sp-2); min-width: 0; }
.p-step-detail { font: var(--t-small); }
.p-step[data-state="current"], .p-step[data-state="failed"] { color: var(--n-text); }
.p-step[data-state="current"] .p-step-label { font-weight: 500; }
.p-step[data-state="current"] .p-step-mark { font-weight: 700; color: var(--n-on-action); background: var(--n-action); box-shadow: var(--sh-shine), 0 0 0 3px var(--wash-strong); }

/* ---- notice and band ------------------------------------------------- */
.p-notice { display: flex; align-items: flex-start; gap: var(--sp-3); padding: var(--sp-4); background: var(--n-surface); border: 1px solid var(--ink-notice); border-radius: var(--r-2); box-shadow: var(--sh-edge), var(--sh-xs); font: var(--t-body); color: var(--n-text); }
.p-notice > .p-icon { margin-top: 2px; }
.p-notice-words { flex: 1; display: flex; flex-direction: column; gap: var(--sp-1); min-width: 0; }
.p-notice-words > .p-press { align-self: flex-start; margin-top: var(--sp-2); }
.p-notice-detail { font: var(--t-small); color: var(--n-text-quiet); }
.p-band { display: flex; align-items: center; gap: var(--sp-3); min-height: 52px; padding: var(--sp-1) var(--sp-4); background: var(--wash-strong); border: 1px solid var(--n-line); border-radius: var(--r-2); font: var(--t-label); color: var(--n-text); }
.p-band-text { flex: 1; min-width: 0; }

/* ---- command --------------------------------------------------------- */
/* A key is a keycap: its foot is the deeper edge. */
.p-kbd { display: inline-block; min-width: 22px; padding: 1px 6px 2px; font: 400 12px/16px var(--font-code); text-align: center; color: var(--n-text-quiet); background: var(--n-surface); border: 1px solid var(--ink-key); border-radius: var(--r-1); box-shadow: inset 0 -1px 0 var(--ink-key), var(--sh-xs); }
.p-command { display: flex; align-items: center; gap: var(--sp-2); padding: var(--sp-1) var(--sp-1) var(--sp-1) var(--sp-4); background: var(--n-sunken); border: 1px solid var(--n-line); border-radius: var(--r-2); box-shadow: var(--sh-inset); }
.p-command > code { flex: 1; min-width: 0; overflow-x: auto; white-space: pre; font: var(--t-code); color: var(--n-text); }

/* ---- loading --------------------------------------------------------- */
.p-skeleton { display: block; width: 100%; }
.p-skeleton > span { display: flex; align-items: center; }
.p-skeleton > span::before { content: ""; width: 100%; height: var(--bar); border-radius: 2px; background: var(--ink-empty); }
.p-skeleton[data-block] { border-radius: var(--r-2); background: var(--ink-empty); }

/* ---- disclosure ------------------------------------------------------ */
.p-disclosure-trigger { display: flex; align-items: center; gap: var(--sp-2); width: 100%; min-height: var(--touch); padding: 0; font: var(--t-label); color: var(--n-text); text-align: left; background: none; border: 0; cursor: pointer; }
.p-disclosure-trigger > .p-icon { color: var(--n-text-muted); transform: rotate(-90deg); transition: transform var(--d-base) var(--ease), color var(--d-quick) var(--ease); }
.p-disclosure-trigger:hover > .p-icon { color: var(--n-text); }
.p-disclosure-trigger[aria-expanded="true"] > .p-icon { transform: none; }
.p-disclosure-panel { padding: var(--sp-1) 0 var(--sp-3); }

/* ---- link ------------------------------------------------------------ */
.p-link { display: inline-flex; align-items: center; gap: var(--sp-2); color: var(--n-text); text-decoration: underline; text-decoration-color: var(--n-line-strong); text-decoration-thickness: 1px; text-underline-offset: 3px; transition: color var(--d-quick) var(--ease), text-decoration-color var(--d-quick) var(--ease); }
.p-link:hover { color: var(--n-action); text-decoration-color: currentColor; }
.p-link[aria-current] { font-weight: 500; text-decoration: none; }
a.p-press { text-decoration: none; }
.p-press[aria-current] { color: var(--n-text); background: var(--wash-strong); }
`
