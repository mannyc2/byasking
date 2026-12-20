/** Fields, and the controls in them. Selected is the same 2 px ink ring everywhere (decision 18). */
export const fieldsCss = `/* ---- fields ---------------------------------------------------------- */
.p-field-words { display: flex; gap: var(--sp-2); font: var(--t-small); color: var(--n-text-quiet); }
.p-field-words[data-error] { color: var(--n-text); }
/* A field is a slight well in the paper. Focus draws the ring and a soft halo of the focus blue around it. */
.p-input { width: 100%; min-height: var(--touch); padding: 0 var(--sp-3); font: var(--t-body); color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); box-shadow: var(--sh-inset); text-overflow: ellipsis; transition: border-color var(--d-quick) var(--ease), box-shadow var(--d-quick) var(--ease); }
.p-input:hover:not(:disabled, :focus) { border-color: var(--n-text-quiet); }
textarea.p-input { display: block; padding: 10px var(--sp-3); field-sizing: content; min-height: calc(3lh + 22px); resize: vertical; }
.p-input[aria-invalid="true"] { border-color: var(--n-text); }
.p-input:disabled { opacity: var(--o-disabled); }
.p-input::placeholder { color: var(--n-text-muted); }
.p-input:focus { outline: 2px solid var(--n-focus); outline-offset: -1px; border-color: transparent; box-shadow: var(--sh-inset), 0 0 0 4px color-mix(in srgb, var(--n-focus) 20%, transparent); }
.p-input[data-error] { border-color: var(--n-text); }
.p-input[data-mono], .p-code-inline { font: var(--t-code); }
.p-choices { display: flex; flex-direction: column; gap: var(--sp-2); }
/* A choice is a card: the selected one wears the 2 px ink ring (decision 18), whatever the pointer does. */
.p-choice { --ring: 0 0 #0000; --rise: var(--sh-xs); display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: var(--touch); padding: 10px var(--sp-4); justify-content: center; text-align: left; color: var(--n-text); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); box-shadow: var(--ring), var(--sh-edge), var(--rise); cursor: pointer; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease), box-shadow var(--d-base) var(--ease); }
.p-choice:hover:not(:disabled, [data-disabled]) { --rise: var(--sh-sm); background: color-mix(in srgb, var(--n-action) 3%, var(--n-surface)); }
.p-choice:hover:not(:disabled, [data-disabled], [data-checked]) { border-color: var(--n-text-quiet); }
.p-choice-label { font: var(--t-label); }
.p-choice-detail, .p-toggle-detail { font: var(--t-small); color: var(--n-text-quiet); }
.p-choice[data-checked] { --ring: inset 0 0 0 1px var(--n-text); border-color: var(--n-text); }
.p-choice:disabled, .p-choice[data-disabled] { --rise: 0 0 #0000; opacity: var(--o-disabled); cursor: not-allowed; }
/* Segments sit in a recessed track, and the picked one is a raised tab with the ink ring. */
.p-choices[data-layout="segmented"] { flex-direction: row; gap: 3px; align-self: flex-start; max-width: 100%; padding: 3px; background: var(--n-sunken); border: 1px solid var(--n-line); border-radius: var(--r-2); box-shadow: var(--sh-inset); }
.p-choices[data-layout="segmented"] > .p-choice { --rise: 0 0 #0000; align-items: center; min-height: 36px; padding: 0 var(--sp-4); min-width: 0; color: var(--n-text-quiet); background: none; border-color: transparent; border-radius: calc(var(--r-2) - 3px); box-shadow: var(--ring), var(--rise); }
.p-choices[data-layout="segmented"] > .p-choice:hover:not(:disabled, [data-disabled], [data-checked]) { color: var(--n-text); background: var(--wash-strong); border-color: transparent; }
.p-choices[data-layout="segmented"] > .p-choice[data-checked] { --rise: var(--sh-sm); color: var(--n-text); background: var(--n-surface); border-color: var(--n-text); }
.p-choices[data-layout="segmented"] > .p-choice[data-checked], .p-choice:focus-visible { position: relative; z-index: 1; }
.p-toggle { display: flex; align-items: flex-start; gap: var(--sp-3); min-height: var(--touch); padding: 10px 0; cursor: pointer; }
.p-toggle[data-end] { justify-content: space-between; gap: var(--sp-6); }
.p-toggle-words { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.p-toggle-label { font: var(--t-body); color: var(--n-text); }
.p-toggle:has(:disabled) { opacity: var(--o-disabled); cursor: not-allowed; }
.p-switch { flex: none; width: 44px; height: 26px; padding: 2px; border: 0; border-radius: 13px; background: var(--n-line-strong); box-shadow: var(--sh-inset); cursor: inherit; transition: background-color var(--d-quick) var(--ease); }
.p-switch[data-checked] { background: var(--n-action); }
.p-switch-thumb { display: block; width: 22px; height: 22px; border-radius: 50%; background: var(--n-surface); box-shadow: var(--sh-sm); transition: transform var(--d-quick) var(--ease); }
.p-switch-thumb[data-checked] { transform: translateX(18px); }
.p-checkbox { flex: none; display: grid; place-items: center; width: 20px; height: 20px; margin-top: 2px; padding: 0; font-size: 14px; color: var(--n-on-action); background: var(--n-surface); border: 1px solid var(--n-line-strong); border-radius: var(--r-1); box-shadow: var(--sh-inset); cursor: inherit; transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease); }
.p-checkbox[data-checked] { background: var(--n-action); border-color: var(--n-action); box-shadow: var(--sh-shine); }
.p-checkbox .p-icon { display: block; stroke-width: 2.5; }
.p-code-field { display: flex; gap: var(--sp-2); }
.p-code-field > .p-input { width: 40px; min-width: 0; padding: 0; font: var(--t-code); font-size: 18px; text-align: center; text-transform: uppercase; }
.p-select { position: relative; }
.p-select > .p-input { appearance: none; padding-right: 40px; cursor: pointer; }
.p-select > .p-icon { position: absolute; right: var(--sp-3); top: calc(50% - 0.6em); color: var(--n-text-muted); pointer-events: none; }
.p-slider { display: flex; flex-direction: column; gap: var(--sp-1); }
.p-slider-control { display: flex; align-items: center; height: var(--touch); padding: 0 11px; touch-action: none; cursor: pointer; }
.p-slider-track { position: relative; flex: 1; height: 6px; border-radius: 3px; background: var(--ink-empty); box-shadow: var(--sh-inset); }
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
.p-file-drop { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: var(--sp-5); border: 1px solid var(--n-line-strong); border-radius: var(--r-3); background: var(--n-sunken); box-shadow: var(--sh-inset); transition: background-color var(--d-quick) var(--ease), border-color var(--d-quick) var(--ease); }
.p-file-drop[data-error] { border-color: var(--n-text); }
.p-file-drop[data-drag-over] { background: var(--wash); border-color: var(--n-text); box-shadow: inset 0 0 0 1px var(--n-text); }

`
