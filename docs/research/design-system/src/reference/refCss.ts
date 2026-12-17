/** Layout for the reference page only. Product UI uses the `p-` primitives. */
export const refCss = `
body { margin: 0; background: var(--n-ground); }
[data-theme] { color: var(--n-text); }
.ref { min-height: 100vh; background: var(--n-ground); font: var(--t-body); }
.ref a { color: inherit; }
.ref-header, .ref-main, .ref-footer { width: 100%; max-width: var(--page-max); margin: 0 auto; padding-inline: var(--sp-6); box-sizing: border-box; }
.ref-header { padding-block: var(--sp-12) var(--sp-6); border-bottom: 1px solid var(--n-line); }
.ref-lede { max-width: 40em; }
.ref-nav-link { color: var(--n-text-quiet); text-decoration: none; }
.ref-nav-link:hover { color: var(--n-text); text-decoration: underline; text-underline-offset: 4px; }
.ref-section { padding-block: var(--sp-12); border-bottom: 1px solid var(--n-line); scroll-margin-top: var(--sp-4); }
.ref-section > .p-stack:first-child .p-text[data-role="body"] { max-width: 44em; }
.ref-footer { padding-block: var(--sp-8) var(--sp-16); }

.ref-chip { width: 32px; height: 32px; border-radius: var(--r-2); border: 1px solid var(--n-line); flex: none; }
.ref-hex { font-family: var(--font-code); font-size: 13px; }

.ref-signals { border-top: 1px solid var(--n-line); }
.ref-signal-row { display: grid; grid-template-columns: 9rem minmax(0, 1.4fr) minmax(0, 1fr) 10rem; gap: var(--sp-5); align-items: center; padding-block: var(--sp-4); border-bottom: 1px solid var(--n-line); }
.ref-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.ref-signal-sample { margin: 0; }
.ref-signal-node { padding: var(--sp-2) var(--sp-3); }

.ref-details summary { cursor: pointer; padding-block: var(--sp-2); }
.ref-contrast { list-style: none; margin: var(--sp-3) 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: var(--sp-2) var(--sp-6); }
.ref-contrast-sample { display: inline-grid; place-items: center; width: 40px; height: 28px; border-radius: var(--r-1); border: 1px solid var(--n-line); font-weight: 600; flex: none; }

.ref-type { border-top: 1px solid var(--n-line); }
.ref-type-row { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: var(--sp-6); align-items: baseline; padding-block: var(--sp-5); border-bottom: 1px solid var(--n-line); }

.ref-scale-key { width: 4.5rem; flex: none; }
.ref-space-bar { height: 12px; background: var(--n-text-quiet); border-radius: 1px; flex: none; }
.ref-radius-box { width: 48px; height: 48px; border: 1.5px solid var(--n-line-strong); background: var(--n-surface); }
.ref-motion-track { position: relative; width: 160px; height: 12px; border-radius: 6px; background: var(--n-sunken); flex: none; }
.ref-motion-dot { position: absolute; left: 0; top: 0; width: 12px; height: 12px; border-radius: 50%; background: var(--n-text); transition-property: transform; transition-timing-function: var(--ease); }
.ref-motion:hover .ref-motion-dot { transform: translateX(148px); }

.ref-entry { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: var(--sp-8); padding-block: var(--sp-8); border-top: 1px solid var(--n-line); }
.ref-entry-name { margin: 0; font-family: var(--font-code); }
.ref-snippet { font-size: 13px; }
.ref-example { align-self: start; }
.ref-mini-scene { min-height: 0; padding: var(--sp-5); }

.ref-list { list-style: none; margin: 0; padding: 0; }
.ref-list-row { padding-block: var(--sp-3); border-top: 1px solid var(--n-line); }
.ref-hide { display: none; }
.ref-says { min-height: 3.2em; }
.ref-conclusion { justify-self: center; }

.ref-session { background: var(--n-ground); border: 1px solid var(--n-line); border-radius: var(--r-3); padding: 0 var(--sp-5) var(--sp-5); }
.ref-session-top { min-height: 56px; padding-inline: var(--sp-2); }
.ref-session-stage { padding: var(--sp-6) var(--sp-8) var(--sp-5); gap: var(--sp-5); min-height: 640px; }
.ref-session-stage .p-scene-body { justify-content: flex-start; padding-top: var(--sp-1); }
.ref-session-map { width: 100%; max-width: 900px; margin: 0 auto; }
.ref-session-cols { align-items: start; }
.ref-session-conclusion { width: 34%; min-width: 220px; }
.ref-session-choices { padding-top: var(--sp-2); }
.ref-session-note { padding-top: var(--sp-2); }
.ref-session-captions { margin-top: auto; padding-top: var(--sp-4); }
.ref-session-count { width: 10rem; }
.ref-session-steps > .p-dots { flex: 0 1 360px; }

@media (max-width: 720px) {
  .ref-session { padding: 0 var(--sp-3) var(--sp-3); }
  .ref-session-stage { padding: var(--sp-4); min-height: 0; }
  .ref-session-cols { grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); }
  .ref-session-cols > .p-stack { gap: var(--sp-2); }
  .ref-session-join { display: none; }
  .ref-session-conclusion { width: 100%; min-width: 0; }
  .ref-session-count { display: none; }
  .ref-session-steps > .p-dots { flex: 1 1 auto; }
  .ref-session .p-node { font-size: 15px; }
}

@media (max-width: 760px) {
  .ref-header, .ref-main, .ref-footer { padding-inline: var(--sp-4); }
  .ref-signal-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .ref-type-row, .ref-entry { grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); }
}
`
