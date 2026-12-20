/** The primitives for a terminal: the same names and options as the web's and the phone's. */
export {
  Box,
  box,
  type Decorator,
  Divider,
  type El,
  Grid,
  grow,
  MEASURE,
  Row,
  row,
  Spacer,
  Stack,
  stack
} from "./layout.ts"
export { Command, Heading, Kbd, Span, Text, Time } from "./text.ts"
export { Icon, iconGlyph } from "./icon.ts"
export { FOCUS_FILL, pressable, Pressable, pressEdges, type TerminalPressableOptions } from "./action.ts"
export { FollowLink, LinkBox, type LinkBoxOptions, NavLink, type TerminalNavLinkOptions } from "./link.ts"
export { Disclosure, Menu, Tabs } from "./menu.ts"
export { Checkbox, ChoiceGroup, CodeField, focusField, SecretField, Selectable, Switch, TextField } from "./fields.ts"
export { Announce, Band, Facts, Mark, Meter, meterBar, Notice, Scroll, Skeleton, StepList } from "./display.ts"
export { Dialog, OVERLAY, type OverlayPlace, Peek, Sheet, Toast, UNDO_KEY } from "./overlay.ts"
export { BarPlot, Code, CodeLine, DATA_COLUMNS, Graph, LinePlot, Token } from "./data.ts"
export { graphText, wrapWords } from "./graph-lines.ts"
export { linePlotLines, plainPlot, sparkline } from "./plot-lines.ts"
export { Join, Node, OWN_BORDER, PICKED, Point, Scene, SceneBar, SceneBody, Track, Word } from "./stage.ts"
export { keyCap, newestFirst, OnEscape, shortcutRow, Shortcuts, terminalKey } from "./keys.ts"
export {
  attribute,
  color,
  type ColorDepth,
  colorDepth,
  type ColorRole,
  ground,
  helper,
  hue,
  ink,
  type Paint,
  paint,
  type Palette,
  paletteOf,
  palettes,
  signalGlyph,
  signalMarks
} from "./theme.ts"
