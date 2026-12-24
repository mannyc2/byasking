/** Fields, and the controls in them. Selected is the same 2 px ink ring everywhere (decision 18). */
export const fieldsCss = `/* ---- fields ---------------------------------------------------------- */
.p-field-words { display: flex; gap: var(--sp-2); font: var(--t-small); color: var(--n-text-quiet); }
.p-field-words[data-error] { color: var(--n-text); }
/* A field is only its edge, so the edge is 3:1. Focus draws the ring and a soft halo of the focus blue around it. */
.p-input { width: 100%; min-height: var(--touch); padding: 0 14px; font: var(--t-body); color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); text-overflow: ellipsis; transition: border-color var(--d-quick) var(--ease), box-shadow var(--d-quick) var(--ease); }
.p-input:hover:not(:disabled, :focus) { border-color: var(--n-text-quiet); }
textarea.p-input { display: block; padding: 11px 14px; field-sizing: content; min-height: calc(3lh + 24px); resize: vertical; }
textarea.p-input[data-grows] { min-height: var(--touch); max-height: 9lh; resize: none; }
.p-input[aria-invalid="true"] { border-color: var(--n-text); }
.p-input:disabled { opacity: var(--o-disabled); }
.p-input::placeholder { color: var(--n-text-muted); }
.p-input:focus { outline: 2px solid var(--n-focus); outline-offset: -1px; border-color: transparent; box-shadow: 0 0 0 4px color-mix(in srgb, var(--n-focus) 18%, transparent); }
.p-input[data-error] { border-color: var(--n-text); }
.p-input[data-mono], .p-code-inline { font: var(--t-code); }
.p-choices { display: flex; flex-direction: column; gap: var(--sp-2); }
/* A choice is a card: the selected one wears the 2 px ink ring (decision 18), whatever the pointer does. */
.p-choice { --ring: 0 0 #0000; --rise: var(--sh-xs); display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 48px; padding: 11px var(--sp-4); justify-content: center; text-align: left; color: var(--n-text); background: var(--n-surface); border: 1px solid var(--edge); border-radius: var(--r-2); box-shadow: var(--ring), var(--rise); cursor: pointer; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease), box-shadow var(--d-quick) var(--ease), transform var(--d-quick) var(--ease); }
.p-choice:hover:not(:disabled, [data-disabled]) { background: color-mix(in srgb, var(--n-text) 3%, var(--n-surface)); }
.p-choice:active:not(:disabled, [data-disabled]) { transform: var(--press); }
.p-choice:hover:not(:disabled, [data-disabled], [data-checked]) { border-color: var(--n-line-strong); }
.p-choice[data-icon] { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: var(--sp-3); align-content: center; align-items: center; }
.p-choice[data-icon] > .p-icon { color: var(--n-text-quiet); }
.p-choice[data-icon][data-checked] > .p-icon { color: inherit; }
.p-choice[data-icon] > .p-icon:has(~ .p-choice-detail) { grid-row: 1 / span 2; }
.p-choices[data-layout="grid"] { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
.p-choice-label { font: var(--t-label); }
.p-choice-detail, .p-toggle-detail { font: var(--t-small); color: var(--n-text-quiet); }
.p-choice[data-checked] { --ring: inset 0 0 0 1px var(--n-text); border-color: var(--n-text); }
.p-choice:disabled, .p-choice[data-disabled] { --rise: 0 0 #0000; opacity: var(--o-disabled); cursor: not-allowed; }
/* Segments sit in one track, and the picked one is filled with ink: a ring inside a track would read as a second box. */
.p-choices[data-layout="segmented"] { flex-direction: row; gap: 2px; align-self: flex-start; max-width: 100%; padding: 3px; background: var(--n-sunken); border-radius: var(--r-2); }
.p-choices[data-layout="segmented"] > .p-choice { --rise: 0 0 #0000; align-items: center; min-height: 38px; padding: 0 var(--sp-4); min-width: 0; color: var(--n-text-quiet); background: none; border-color: transparent; border-radius: 9px; }
.p-choices[data-layout="segmented"] > .p-choice[data-icon] { grid-template-columns: auto auto; column-gap: var(--sp-2); }
.p-choices[data-layout="segmented"] > .p-choice[data-icon] > .p-icon { color: inherit; }
.p-choices[data-layout="segmented"] > .p-choice:hover:not(:disabled, [data-disabled], [data-checked]) { color: var(--n-text); background: var(--wash-strong); border-color: transparent; }
.p-choices[data-layout="segmented"] > .p-choice[data-checked] { --ring: 0 0 #0000; color: var(--n-on-inverse); background: var(--n-inverse); border-color: transparent; }
.p-choices[data-layout="segmented"] > .p-choice[data-checked], .p-choice:focus-visible { position: relative; z-index: 1; }
.p-toggle { display: flex; align-items: flex-start; gap: var(--sp-3); min-height: var(--touch); padding: 10px 0; cursor: pointer; }
.p-toggle[data-end] { justify-content: space-between; gap: var(--sp-6); }
.p-toggle-words { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.p-toggle-label { font: var(--t-body); color: var(--n-text); }
.p-toggle:has(:disabled) { opacity: var(--o-disabled); cursor: not-allowed; }
.p-switch { flex: none; width: 46px; height: 28px; padding: 3px; border: 0; border-radius: 14px; background: var(--n-line-strong); cursor: inherit; transition: background-color var(--d-quick) var(--ease); }
.p-switch[data-checked] { background: var(--n-action); }
.p-switch-thumb { display: block; width: 22px; height: 22px; border-radius: 50%; background: var(--n-surface); box-shadow: var(--sh-sm); transition: transform var(--d-quick) var(--ease); }
.p-switch-thumb[data-checked] { transform: translateX(18px); }
.p-checkbox { flex: none; display: grid; place-items: center; width: 22px; height: 22px; margin-top: 1px; padding: 0; font-size: 14px; color: var(--n-on-action); background: var(--n-surface); border: 1.5px solid var(--n-line-strong); border-radius: 7px; cursor: inherit; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease); }
.p-checkbox[data-checked] { background: var(--n-action); border-color: var(--n-action); }
.p-checkbox .p-icon { display: block; stroke-width: 2.5; }
.p-code-field { display: flex; gap: var(--sp-2); }
.p-code-field > .p-input { flex: 0 1 48px; width: 48px; min-width: 0; padding: 0; font: var(--t-code); font-size: 18px; text-align: center; text-transform: uppercase; }
.p-select { position: relative; }
.p-select > .p-input { appearance: none; padding-right: 40px; cursor: pointer; }
.p-select > .p-icon { position: absolute; right: var(--sp-3); top: calc(50% - 0.6em); color: var(--n-text-muted); pointer-events: none; }
.p-slider { display: flex; flex-direction: column; gap: var(--sp-1); }
.p-slider-control { display: flex; align-items: center; height: var(--touch); padding: 0 11px; touch-action: none; cursor: pointer; }
.p-slider-track { position: relative; flex: 1; height: 6px; border-radius: 3px; background: var(--ink-empty); }
.p-slider-filled { position: absolute; left: var(--slider-indicator-start); width: var(--slider-indicator-size); height: 100%; border-radius: 3px; background: var(--n-action); }
.p-slider-thumb { position: absolute; left: var(--slider-thumb-position); top: 50%; width: 22px; height: 22px; transform: translate(-50%, -50%); border-radius: 50%; background: var(--n-surface); border: 2px solid var(--n-action); box-shadow: var(--sh-sm); }
.p-slider-thumb:has(:focus-visible) { outline: 2px solid var(--n-focus); outline-offset: 2px; }
.p-slider-marks { position: relative; height: 20px; margin: 0 11px; font: var(--t-small); color: var(--n-text-muted); }
.p-slider-marks > span { position: absolute; left: calc(var(--at) * 100%); transform: translateX(-50%); white-space: nowrap; }
/* Near an edge a mark hangs inward from its value, out to the thumb's edge at the end of the track. */
.p-slider-marks > span[data-side="start"] { transform: translateX(-11px); }
.p-slider-marks > span[data-side="end"] { transform: translateX(calc(-100% + 11px)); }
.p-slider[data-disabled], .p-file-drop[data-disabled] { opacity: var(--o-disabled); }
.p-file-drop[data-disabled] .p-press { opacity: 1; }
.p-file-drop { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: var(--sp-5); border: 1px solid var(--edge); border-radius: 16px; background: var(--n-surface); transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease); }
.p-file-drop[data-error] { border-color: var(--n-text); }
.p-file-drop[data-drag-over] { background: var(--wash); border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }

`
