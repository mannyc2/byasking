/** The session pieces, until they move to the components package. */
export const sessionCss = `/* ---- session --------------------------------------------------------- */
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
.p-menu { min-width: 232px; padding: var(--sp-1) 0; }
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
`
