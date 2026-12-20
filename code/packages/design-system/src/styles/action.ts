/**
 * Buttons. One stands on the page: a hairline, a soft shadow, and an edge catching the light. Under a pointer it rises
 * a pixel (`--lift`, which is none without hover or with less motion) and settles back while pressed. Its shadow is
 * three layers, `--ring`, `--shine` and `--rise`, so a state changes one of them without undoing another.
 *
 * A hover rule always says `:not([data-disabled])`: something that can't be pressed doesn't answer the pointer.
 */
export const actionCss = `/* ---- action ---------------------------------------------------------- */
.p-press { --ring: 0 0 #0000; --shine: 0 0 #0000; --rise: 0 0 #0000; display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); min-height: var(--touch); padding: 0 var(--sp-4); font: var(--t-label); border-radius: var(--r-2); border: 1px solid transparent; background: transparent; color: var(--n-text); box-shadow: var(--ring), var(--shine), var(--rise); cursor: pointer; white-space: nowrap; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease), color var(--d-quick) var(--ease), box-shadow var(--d-base) var(--ease), transform var(--d-base) var(--ease); }
.p-press[data-size="small"] { min-height: 36px; padding: 0 var(--sp-3); font: var(--t-small); font-weight: 500; }
.p-press[data-emphasis="primary"] { --shine: var(--sh-shine); --rise: var(--sh-sm); background: var(--n-action); border-color: color-mix(in srgb, var(--n-action) 82%, #000); color: var(--n-on-action); }
.p-press[data-emphasis="primary"]:hover:not([data-disabled]) { --rise: var(--sh-md); background: color-mix(in srgb, var(--n-action) 90%, var(--n-surface)); transform: translateY(var(--lift)); }
.p-press[data-emphasis="danger"] { --shine: var(--sh-shine); --rise: var(--sh-sm); background: var(--n-danger); border-color: color-mix(in srgb, var(--n-danger) 82%, #000); color: var(--n-on-danger); }
.p-press[data-emphasis="danger"]:hover:not([data-disabled]) { --rise: var(--sh-md); background: color-mix(in srgb, var(--n-danger) 90%, var(--n-surface)); transform: translateY(var(--lift)); }
.p-press[data-emphasis="plain"] { --shine: var(--sh-edge); --rise: var(--sh-xs); background: var(--n-surface); border-color: var(--edge, var(--n-line-strong)); }
.p-press[data-emphasis="plain"]:hover:not([data-disabled]) { --edge: var(--n-text-quiet); --rise: var(--sh-sm); background: color-mix(in srgb, var(--n-action) 4%, var(--n-surface)); transform: translateY(var(--lift)); }
.p-press[data-emphasis="bare"] { padding: 0 var(--sp-2); color: var(--n-text-quiet); }
.p-press[data-emphasis="bare"]:hover:not([data-disabled]) { color: var(--n-text); background: var(--wash-strong); }
.p-press:is([data-emphasis="primary"], [data-emphasis="danger"], [data-emphasis="plain"]):active:not([data-disabled]) { --rise: var(--sh-xs); transform: none; transition-duration: var(--d-quick); }
.p-press[data-disabled] { --rise: 0 0 #0000; opacity: var(--o-disabled); cursor: not-allowed; }
.p-press[data-pressed] { --ring: inset 0 0 0 1px var(--n-text); border-color: var(--n-text); }
.p-press[data-icon-only] { width: var(--touch); padding: 0; }
.p-press[data-icon-only][data-size="small"] { width: 36px; }
`
