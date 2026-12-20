/** Fields, and the controls in them. Selected is the same 2 px ink ring everywhere (decision 18). */
export const fieldsCss = `/* ---- fields ---------------------------------------------------------- */
.p-field-words { display: flex; gap: var(--sp-2); font: var(--t-small); color: var(--n-text-quiet); }
.p-field-words[data-error] { color: var(--n-text); }
.p-input { width: 100%; min-height: var(--touch); padding: 0 var(--sp-3); font: var(--t-body); color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); text-overflow: ellipsis; }
textarea.p-input { display: block; padding: 10px var(--sp-3); field-sizing: content; min-height: calc(3lh + 22px); resize: vertical; }
.p-input[aria-invalid="true"] { border-color: var(--n-text); }
.p-input:disabled { opacity: var(--o-disabled); }
.p-input::placeholder { color: var(--n-text-muted); }
.p-input:focus { outline: 2px solid var(--n-focus); outline-offset: -1px; border-color: transparent; }
.p-input[data-error] { border-color: var(--n-text); }
.p-input[data-mono], .p-code-inline { font: var(--t-code); }
.p-choices { display: flex; flex-direction: column; gap: var(--sp-2); }
.p-choice { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: var(--touch); padding: 10px var(--sp-4); justify-content: center; text-align: left; color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); cursor: pointer; }
.p-choice:hover:not(:disabled, [data-disabled]) { border-color: var(--n-text-quiet); }
.p-choice-label { font: var(--t-label); }
.p-choice-detail, .p-toggle-detail { font: var(--t-small); color: var(--n-text-quiet); }
.p-choice[data-checked] { border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }
.p-choice:disabled, .p-choice[data-disabled] { opacity: var(--o-disabled); cursor: not-allowed; }
.p-choices[data-layout="segmented"] { flex-direction: row; gap: 0; align-self: flex-start; max-width: 100%; }
.p-choices[data-layout="segmented"] > .p-choice { align-items: center; padding: 0 var(--sp-4); min-width: 0; border-radius: 0; margin-left: -1px; }
.p-choices[data-layout="segmented"] > .p-choice:first-of-type { margin-left: 0; border-radius: var(--r-2) 0 0 var(--r-2); }
.p-choices[data-layout="segmented"] > .p-choice:last-of-type { border-radius: 0 var(--r-2) var(--r-2) 0; }
.p-choices[data-layout="segmented"] > .p-choice[data-checked], .p-choice:focus-visible { position: relative; z-index: 1; }
.p-toggle { display: flex; align-items: flex-start; gap: var(--sp-3); min-height: var(--touch); padding: 10px 0; cursor: pointer; }
.p-toggle[data-end] { justify-content: space-between; gap: var(--sp-6); }
.p-toggle-words { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.p-toggle-label { font: var(--t-body); color: var(--n-text); }
.p-toggle:has(:disabled) { opacity: var(--o-disabled); cursor: not-allowed; }
.p-switch { flex: none; width: 44px; height: 26px; padding: 2px; border: 0; border-radius: 13px; background: var(--n-line-strong); cursor: inherit; transition: background-color var(--d-quick) var(--ease); }
.p-switch[data-checked] { background: var(--n-action); }
.p-switch-thumb { display: block; width: 22px; height: 22px; border-radius: 50%; background: var(--n-surface); transition: transform var(--d-quick) var(--ease); }
.p-switch-thumb[data-checked] { transform: translateX(18px); }
.p-checkbox { flex: none; display: grid; place-items: center; width: 20px; height: 20px; margin-top: 2px; padding: 0; font-size: 14px; color: var(--n-on-action); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-1); cursor: inherit; }
.p-checkbox[data-checked] { background: var(--n-action); border-color: var(--n-action); }
.p-checkbox .p-icon { display: block; stroke-width: 2.5; }
.p-code-field { display: flex; gap: var(--sp-2); }
.p-code-field > .p-input { width: 40px; min-width: 0; padding: 0; font: var(--t-code); font-size: 18px; text-align: center; text-transform: uppercase; }
.p-select { position: relative; }
.p-select > .p-input { appearance: none; padding-right: 40px; cursor: pointer; }
.p-select > .p-icon { position: absolute; right: var(--sp-3); top: calc(50% - 0.6em); color: var(--n-text-muted); pointer-events: none; }
.p-slider { display: flex; flex-direction: column; gap: var(--sp-1); }
.p-slider-control { display: flex; align-items: center; height: var(--touch); padding: 0 11px; touch-action: none; cursor: pointer; }
.p-slider-track { position: relative; flex: 1; height: 4px; border-radius: 2px; background: var(--ink-empty); }
.p-slider-filled { position: absolute; left: var(--slider-indicator-start); width: var(--slider-indicator-size); height: 100%; border-radius: 2px; background: var(--n-text); }
.p-slider-thumb { position: absolute; left: var(--slider-thumb-position); top: 50%; width: 22px; height: 22px; transform: translate(-50%, -50%); border-radius: 50%; background: var(--n-surface); border: 2px solid var(--n-text); }
.p-slider-thumb:has(:focus-visible) { outline: 2px solid var(--n-focus); outline-offset: 2px; }
.p-slider-marks { position: relative; height: 20px; margin: 0 11px; font: var(--t-small); color: var(--n-text-muted); }
.p-slider-marks > span { position: absolute; left: calc(var(--at) * 100%); transform: translateX(-50%); white-space: nowrap; }
/* Near an edge a mark hangs inward from its value, out to the thumb's edge at the end of the track. */
.p-slider-marks > span[data-side="start"] { transform: translateX(-11px); }
.p-slider-marks > span[data-side="end"] { transform: translateX(calc(-100% + 11px)); }
.p-slider[data-disabled], .p-file-drop[data-disabled] { opacity: var(--o-disabled); }
.p-file-drop[data-disabled] .p-press { opacity: 1; }
.p-file-drop { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: var(--sp-5); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); background: var(--n-surface); }
.p-file-drop[data-error] { border-color: var(--n-text); }
.p-file-drop[data-drag-over] { border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }

`
