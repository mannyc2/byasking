import * as Live from "./ui/announcer.js";
export { announce, AnnouncementLog, Announcer, layerRecorder, layerRef, make, WINDOW_MS } from "./internal/board/a11y.js";
/**
 * An announcer that speaks through live regions in the page's document, one a level (`aria-live` polite and
 * assertive), visually hidden at the end of its body and removed with the layer. Platform code, kept with the views;
 * the document is read as the layer is built, and a build with none dies saying so.
 */
export const layerUi = Live.layerUi;
