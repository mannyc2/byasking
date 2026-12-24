/** What opens over the page, and tabs. */
export const overlayCss = `/* ---- overlays --------------------------------------------------------- */
.p-scrim { position: fixed; inset: 0; background: var(--n-scrim); transition: opacity var(--d-base) var(--ease); }
.p-scrim[data-starting-style], .p-scrim[data-ending-style] { opacity: 0; }
/* What floats over the page casts the deepest shadow. Dark has no light to cast it, so there the edge alone lifts it. */
.p-float { color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line); border-radius: var(--r-2); box-shadow: var(--sh-lg); outline: none; }
[data-theme="dark"] .p-float { border-color: var(--n-line-strong); }
@media (prefers-color-scheme: dark) { [data-theme="system"] .p-float { border-color: var(--n-line-strong); } }
[data-theme="dark"] .p-float { box-shadow: none; }
@media (prefers-color-scheme: dark) { [data-theme="system"] .p-float { box-shadow: none; } }
.p-overlay-title:focus { outline: none; }
.p-dialog-place { position: fixed; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: var(--sp-4); overflow: auto; overscroll-behavior: contain; }
.p-dialog { display: flex; flex-direction: column; gap: var(--sp-3); width: 100%; max-width: 460px; padding: 28px; border-radius: 24px; transition: opacity var(--d-base) var(--ease), transform var(--d-base) var(--ease); }
.p-dialog[data-starting-style], .p-dialog[data-ending-style] { opacity: 0; transform: translateY(8px) scale(0.98); }
/* A body with nothing to see, such as only words for screen readers, leaves no gap. */
.p-dialog-body:not(:has(:not(.p-stack, .p-row, .p-sr))) { position: absolute; }
.p-dialog > h2 + .p-dialog-body { margin-top: var(--sp-2); }
.p-dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--sp-3); margin-top: var(--sp-3); }
.p-sheet { position: fixed; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; max-height: 92dvh; color: var(--n-text); background: var(--n-surface); border-radius: 24px 24px 0 0; box-shadow: 0 -12px 40px -16px color-mix(in srgb, #000 30%, transparent); outline: none; transform: translateY(calc(var(--drawer-snap-point-offset, 0px) + var(--drawer-swipe-movement-y, 0px))); transition: transform var(--d-base) var(--ease); }
.p-sheet[data-sizes] { height: 92dvh; }
.p-sheet[data-starting-style], .p-sheet[data-ending-style] { transform: translateY(100%); }
.p-sheet-grip { flex: none; align-self: center; display: grid; place-items: center; width: 64px; height: 24px; margin-bottom: -8px; padding: 0; background: none; border: 0; cursor: pointer; }
.p-sheet-grip::before { content: ""; width: 36px; height: 4px; border-radius: 2px; background: var(--n-line-strong); }
.p-sheet-bar { flex: none; display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: var(--sp-4) var(--sp-3) var(--sp-3) var(--sp-5); }
.p-sheet-body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 0 var(--sp-5) calc(var(--sp-6) + env(safe-area-inset-bottom, 0px) + var(--drawer-snap-point-offset, 0px)); }
.p-sheet[data-beside] { left: auto; top: 0; width: min(440px, 100vw); max-height: none; border-left: 1px solid var(--n-line); border-radius: 0; box-shadow: -16px 0 40px -24px color-mix(in srgb, #000 35%, transparent); transform: translateX(var(--drawer-swipe-movement-x, 0px)); }
.p-sheet[data-beside][data-starting-style], .p-sheet[data-beside][data-ending-style] { transform: translateX(100%); }
.p-peek-trigger { position: relative; padding: 0; font: var(--t-label); color: var(--n-text); background: none; border: 0; cursor: pointer; text-decoration: underline; text-decoration-color: var(--n-line-strong); text-underline-offset: 3px; }
.p-peek-trigger::after { content: ""; position: absolute; inset: -11px -4px; }
.p-peek-trigger:hover, .p-peek-trigger[data-popup-open] { text-decoration-color: currentColor; }
.p-peek-trigger[data-look="chip"] { padding: 1px 7px; font: var(--t-small); font-variant-numeric: tabular-nums; color: var(--n-text-quiet); white-space: nowrap; text-decoration: none; background: var(--n-surface); border: 1px solid var(--edge); border-radius: var(--r-1); transition: color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease), background-color var(--d-quick) var(--ease); }
.p-peek-trigger[data-look="chip"]:hover, .p-peek-trigger[data-look="chip"][data-popup-open] { color: var(--n-text); background: color-mix(in srgb, var(--n-action) 5%, var(--n-surface)); border-color: var(--n-text); }
.p-peek { display: flex; flex-direction: column; gap: var(--sp-2); width: max-content; max-width: min(360px, var(--available-width)); max-height: var(--available-height); padding: var(--sp-5); border-radius: 16px; overflow: auto; overscroll-behavior: contain; transition: opacity var(--d-quick) var(--ease); }
.p-peek[data-starting-style], .p-peek[data-ending-style] { opacity: 0; }
.p-peek-bar { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--sp-4); }
.p-peek-bar > .p-press { margin: -8px -8px -8px 0; }
.p-toasts { inset: auto auto calc(var(--above, 0px) + var(--sp-6)) var(--sp-6); display: grid; margin: 0; padding: 0; border: 0; background: none; overflow: visible; outline: none; }
.p-toast { grid-area: 1 / 1; align-self: end; display: flex; align-items: center; gap: var(--sp-5); min-height: 52px; max-width: min(420px, calc(100vw - 2 * var(--sp-4))); padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4); color: var(--n-on-inverse); background: var(--n-inverse); border-radius: 16px; box-shadow: var(--sh-lg); translate: var(--toast-swipe-movement-x, 0px) var(--toast-swipe-movement-y, 0px); transition: opacity var(--d-base) var(--ease), transform var(--d-base) var(--ease), translate var(--d-base) var(--ease); }
.p-toast[data-starting-style], .p-toast[data-ending-style] { opacity: 0; transform: translateY(8px); }
.p-toast-words { flex: 1; display: flex; flex-direction: column; min-width: 0; padding: var(--sp-1) var(--sp-2) var(--sp-1) 0; font: var(--t-small); }
.p-toast-text { font: var(--t-label); }
.p-toast-undo { flex: none; min-height: 36px; padding: 0 var(--sp-3); font: var(--t-label); color: inherit; border: 0; border-radius: 10px; background: color-mix(in srgb, currentColor 14%, transparent); cursor: pointer; }
.p-toast-undo:hover { background: color-mix(in srgb, currentColor 24%, transparent); }
.p-toast-undo:focus-visible { outline-color: currentColor; }
.p-tabs { display: flex; flex-direction: column; gap: var(--sp-5); min-width: 0; }
/* The current tab is in full ink, over a bar of the action's colour that grows in from its middle. */
.p-tab-list { position: relative; display: flex; gap: var(--sp-5); overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--n-line); }
.p-tab { position: relative; flex: none; display: inline-flex; align-items: center; gap: var(--sp-2); min-height: 48px; padding: 0; font: var(--t-label); color: var(--n-text-muted); background: none; border: 0; cursor: pointer; transition: color var(--d-quick) var(--ease), background-color var(--d-quick) var(--ease); }
.p-tab-count { min-width: 22px; padding: 0 6px; font: 600 13px/22px var(--font-ui); font-variant-numeric: tabular-nums; text-align: center; color: var(--n-text-quiet); background: var(--n-sunken); border-radius: 11px; }
.p-tab[data-active] > .p-tab-count { color: var(--on-soft); background: var(--soft); }
.p-tab::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--n-action); transform: scaleX(0); transition: transform var(--d-base) var(--ease); }
.p-tab:hover { color: var(--n-text); }
.p-tab:focus-visible { outline-offset: -2px; }
.p-tab[data-active] { color: var(--n-text); }
.p-tab[data-active]::after { transform: none; }
.p-tabs[data-orientation="vertical"] { flex-direction: row; gap: var(--sp-8); align-items: flex-start; }
.p-tabs[data-orientation="vertical"] > .p-tab-list { flex: none; flex-direction: column; gap: 2px; width: 220px; border-bottom: 0; }
.p-tabs[data-orientation="vertical"] .p-tab { gap: var(--sp-3); min-height: var(--touch); padding: 0 var(--sp-3); text-align: left; color: var(--n-text-quiet); border-radius: var(--r-2); }
.p-tabs[data-orientation="vertical"] .p-tab:hover { color: var(--n-text); background: var(--wash-strong); }
.p-tabs[data-orientation="vertical"] .p-tab::after { content: none; }
.p-tabs[data-orientation="vertical"] .p-tab[data-active] { color: var(--on-soft); background: var(--soft); }
.p-tab-panel { flex: 1; min-width: 0; outline-offset: 4px; }
.p-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.p-scroll[data-axis="across"] { display: flex; overflow: auto hidden; }
.p-menu-positioner { margin: 0; padding: 0; border: 0; background: transparent; overflow: visible; color: inherit; }
.p-menu { min-width: 232px; padding: 6px; border-radius: 16px; }
.p-menu-item { display: flex; align-items: flex-start; gap: var(--sp-3); padding: 9px var(--sp-3); font: var(--t-body); font-size: 15px; color: var(--n-text); border-radius: 10px; cursor: pointer; outline: none; }
.p-menu-item > .p-icon { flex: none; margin-top: 2px; color: var(--n-text-muted); }
.p-menu-item-words { flex: 1; min-width: 0; display: grid; }
.p-menu-detail { max-width: 30ch; font: var(--t-small); color: var(--n-text-muted); }
.p-menu-item[data-picked] { font-weight: 600; }
.p-menu-item[data-picked] > .p-icon { color: var(--n-action); }
.p-menu-item[data-highlighted] { background: var(--wash-strong); }
/* The button's own words give way before the page does. */
.p-menu-words { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.p-menu-down { display: inline-flex; font-size: 0.8em; color: var(--n-text-muted); }
@media (max-width: 640px) {
  .p-dialog-actions > * { flex: 1 1 auto; }
  .p-toasts { inset: auto var(--sp-4) calc(var(--above, 0px) + var(--sp-4) + env(safe-area-inset-bottom, 0px)); width: auto; }
  .p-toast { max-width: none; }
}
`
