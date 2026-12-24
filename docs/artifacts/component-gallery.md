# Component gallery: the standard

Status: accepted, 2026-12-19. The code is in `code/apps/gallery`. Run it from `code/` with `pnpm gallery`.

The gallery shows every component we ship, in every state and variant, at the widths and on the surfaces it's used on. A component isn't finished until it has an exhibit here.

## The four views

| View | Address | What it's for |
| --- | --- | --- |
| Inspect | `/exhibit/:id` | One exhibit at full size. Pick its state, variants and width. |
| Variants | `/variants/:id` | Every state and option on one sheet. |
| Viewports | `/viewports/:id` | Phone, MCP inline and desktop side by side, at one scale. |
| Surfaces | `/surfaces/:id` | Every surface at once, then a thread with one post per state. |

On Surfaces, pressing something in one frame changes the others too. The frames in the thread can't be pressed; "Try it" brings that state to the top.

Dark, reduced motion, "Show parts" and colour vision apply to every frame in every view.

## The surfaces

| Surface | Size | Source |
| --- | --- | --- |
| Web, desktop | 1024 × 768 | Live |
| Web, phone | 390 × 844 | Live |
| MCP App in claude.ai | 540 × 730 | Live |
| Terminal | 660 × 440, 80 columns | Mock-up |
| iOS | 390 × 844 | Live, drawn by a browser |

- **Live** runs the component itself.
- **Live, drawn by a browser** is the real iOS view, for every iOS frame. An exhibit that lists iOS has to give one, with `renderNative`. A native view is a tree of data, so `src/frame/NativeView.ts` writes that tree as HTML. Layout, colours, type and presses are the view's own. The system's own controls and sheets are drawn to look like it in `src/frame/nativeControls.ts` and `frame.css`, so only their place, words and presses are true. How iOS breaks lines, how its sheets move, menus and haptics still need a simulator. A style or control the drawing doesn't know throws, so nothing goes missing quietly.
- **Mock-up** is HTML made to look like a surface we haven't built the view for yet. It shows the intended design and proves nothing about a real terminal. That's every terminal frame, and nothing else.

The sizes are in `src/core/surfaces.ts`. They're tall enough for the whole session stage, our tallest screen, because a frame in the thread can't be scrolled.

## Adding an exhibit

1. Write `src/exhibits/<name>.exhibit.ts` with `defineExhibit`.
2. Add it to `src/exhibits/loaders.ts` and run `pnpm --filter @tutor/gallery manifest`. Run that again whenever its title, states or variants change.
3. Run `pnpm --filter @tutor/gallery test`, then look at all four views, in light and dark.

Exhibits named `kit-*` are the parts the other components are put together from (`Panel`, `Badge`, `Emblem` and so on). Exhibits named `cont-*` come from the Wave 2 lanes. Each lane's own test (`test/cont-<set>.test.ts`) draws them in every state, option and surface, and Wave 3 adds them to the list.

| Field | Rule |
| --- | --- |
| `id` | Unique. It's in the address, so don't rename it casually. |
| `title`, `summary` | The component's name, and one sentence on when to use it. |
| `group`, `kind` | The group is the heading it's listed under. |
| `states` | At least one, each with a description. Include the awkward ones: empty, disabled, failed, waiting. |
| `variants` | One axis per option of the component. The default must be one of the options. |
| `surfaces` | Only the surfaces it's really drawn on. |
| `defaultViewport` | The width Inspect opens at. |
| `coversPage` | Set it for anything that opens over the whole page. Its states then get a frame each on Variants, because two open dialogs can't share a page. |
| `code` | Optional. The shortest real use of it. |
| `renderWeb` | Required. Web and MCP both use it. |
| `renderNative` | The real iOS view, from `@tutor/design-system/native`, `@tutor/ui/native` or a set's own `@tutor/ui/<set>/native`. If `surfaces` lists iOS it needs one. |
| `renderTerminal` | A mock-up. If `surfaces` lists the terminal it needs one. |
| `renderMatrix` | Optional. Without it, the Variants sheet is made from `states` and `variants`. |

Rules for the render functions:

- **Draw the real component.** Import it from `@tutor/design-system` or `@tutor/ui`, under `/web` or `/native` (or `/<set>/web` and `/<set>/native` for the sets `corpus`, `dashboard`, `session-stage` and `account`). Never copy its markup into an exhibit.
- **Everything comes from `ctx`.** Read the state and variants from it, and keep nothing outside it, so that a URL always shows the same thing.
- **Report changes with `ctx.onSync`.** That's how the other frames follow.
- **Put `ctx.instance` in a component's `key`.** The Variants sheet draws the same component many times on one page, and a repeated key crashes it.
- **Start a component that keeps state with `startedFrom`** (`src/frame/startedFrom.ts`). It takes the model a state stands for and runs from there, so every state can be pressed. Put `ctx.state` in its `key`, or it keeps the model it had.
- **Classes start with `g-`** and are styled in `src/frame.css`. Styles for the gallery itself start with `s-` and are in `src/gallery.css`.

## What the tests check

`test/exhibits.test.ts` covers every registered exhibit:

- its id is unique and its group is listed
- its declared surfaces match its render functions
- it draws in every state and every option, on every surface it names
- a component that keeps state starts in the one the exhibit picked, on the web and on iOS
- every `g-` class has a style
- every colour pair meets its contrast target

The tests don't run in a browser, so they can't see layout. Text that overlaps, is cut off or overflows only shows when you look.

## How it works

Each exhibit is drawn in an iframe of its own, so media queries and `vh` see the frame's width and not the window's. The frame's URL hash says what to show. Changing a control replaces only the hash, which avoids a reload and adds nothing to the browser's history. A frame loads once it's within 400px of the screen.

When something is pressed, the frame posts a message to the gallery, which checks it against a schema and updates every frame's hash. The messages and the hash format are in `src/core/protocol.ts`.
