/**
 * The board's view's plugins (`BoardView.plugins`), each in its own module and each generic in the board's model, so
 * a page loads only those it uses.
 */
export { build } from "./plugins/build.js";
export { cards } from "./plugins/cards.js";
export { copy } from "./plugins/copy.js";
export { minimap } from "./plugins/minimap.js";
export { snapGuides } from "./plugins/snapGuides.js";
export { zoomHud } from "./plugins/zoomHud.js";
