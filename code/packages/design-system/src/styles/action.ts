/**
 * Buttons: flat, and one colour. A solid ultramarine for the one thing to do, a tint of it for what a row offers, an
 * outline, and bare words. A press answers by sinking a little (`--press`, which is none with less motion). The shadow
 * is two layers, `--ring` and `--rise`, so a state changes one of them without undoing the other.
 *
 * A hover rule always says `:not([data-disabled])`: something that can't be pressed doesn't answer the pointer.
 */
export const actionCss = `/* ---- action ---------------------------------------------------------- */
.p-press { --ring: 0 0 #0000; --rise: 0 0 #0000; display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); min-height: var(--touch); padding: 0 18px; font: var(--t-label); border-radius: var(--r-2); border: 1px solid transparent; background: transparent; color: var(--n-text); box-shadow: var(--ring), var(--rise); cursor: pointer; white-space: nowrap; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease), color var(--d-quick) var(--ease), box-shadow var(--d-quick) var(--ease), transform var(--d-quick) var(--ease); }
.p-press[data-size="small"] { min-height: 36px; padding: 0 14px; font: var(--t-small); font-weight: 600; border-radius: 10px; }
.p-press[data-size="large"] { min-height: 52px; padding: 0 var(--sp-6); font-size: 17px; border-radius: 14px; }
.p-press[data-emphasis="primary"] { background: var(--n-action); color: var(--n-on-action); }
.p-press[data-emphasis="primary"]:hover:not([data-disabled]) { background: color-mix(in srgb, var(--n-action) 86%, var(--n-text)); }
.p-press[data-emphasis="danger"] { background: var(--n-danger); color: var(--n-on-danger); }
.p-press[data-emphasis="danger"]:hover:not([data-disabled]) { background: color-mix(in srgb, var(--n-danger) 86%, var(--n-text)); }
.p-press[data-emphasis="soft"] { background: var(--soft); color: var(--on-soft); }
.p-press[data-emphasis="soft"]:hover:not([data-disabled]) { background: color-mix(in srgb, var(--soft) 88%, var(--on-soft)); }
.p-press[data-emphasis="plain"] { --rise: var(--sh-xs); background: var(--n-surface); border-color: var(--edge); }
.p-press[data-emphasis="plain"]:hover:not([data-disabled]) { border-color: var(--n-line-strong); background: color-mix(in srgb, var(--n-text) 3%, var(--n-surface)); }
.p-press[data-emphasis="bare"] { padding: 0 10px; color: var(--n-text-quiet); }
.p-press[data-emphasis="bare"]:hover:not([data-disabled]) { color: var(--n-text); background: var(--wash-strong); }
.p-press:active:not([data-disabled]) { transform: var(--press); }
.p-press[data-disabled] { --rise: 0 0 #0000; opacity: var(--o-disabled); cursor: not-allowed; }
.p-press[data-pressed]:not([data-emphasis="soft"]) { --ring: inset 0 0 0 1px var(--n-text); border-color: var(--n-text); }
.p-press[data-icon-only] { width: var(--touch); padding: 0; }
.p-press[data-icon-only][data-size="small"] { width: 36px; }
.p-press[data-icon-only][data-size="large"] { width: 52px; }
/* A place to go, in a list of them: it fills the row, and the one you're on wears the tint. */
.p-press[data-row] { width: 100%; justify-content: flex-start; gap: var(--sp-3); padding: 0 var(--sp-3); }
.p-press[aria-current] { color: var(--on-soft); background: var(--soft); }
`
