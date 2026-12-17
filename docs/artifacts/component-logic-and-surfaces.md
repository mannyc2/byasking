# Socratic tutor: component logic and surfaces

Dec 15, 2026

## At a glance

Use the split effect/ui already ships: `Component.define(...).logic(...)` holds everything but the view, and each surface finishes it with its own host. No framework of our own is needed, and the worked example below type-checks on all three surfaces today.

- **Logic, one file per component:** `StatedGuess.logic.ts` holds the props, Model, messages, events, variant Schemas, Commands, `init`, `update`, host-free subscriptions, `head` and pure derived values. It imports no host.
- **Web:** `Html.component(StatedGuessLogic)` in `effect/ui/html`, styled with our design-system decorators and the DOM-only `effect/ui/kit`, deployed by Alchemy's `Website.EffectUI` as planned.
- **iOS:** `Native.component(StatedGuessLogic)` from `@effect/ui-native` 4.2.1, which draws real UIKit views through React Native's Fabric renderer without React. The app is built and exported with Expo and Xcode.
- **Terminal:** `OpenTui.component(StatedGuessLogic)` from `@effect/ui-opentui` 4.2.1 on `@opentui/core` 0.9, run with Bun.
- **Tests:** most tests drive the logic with `Story` and `Story.explore`, with no host at all. Each surface keeps a few tests of its own keys, focus and layout.

*Diagram: One logic file drives the web, iOS and the terminal (logic and views · one logic file, three surface views)*

The logic file sits in the middle: tests drive it with no view, the shared services feed its Commands, and each surface wraps it in a view of its own.

The cost is three views per component where a surface needs it, and two young host packages: the native host is marked experimental and is two weeks old.

## What effect/ui gives us today

Everything a component needs except markup is already host-free in effect 4.2.1. Read from the npm packages and their `ai-docs` on 2026-12-15; every effect/ui module is marked experimental, so it can break even in a patch release.

| Piece | Module | Host-free | Notes |
| --- | --- | --- | --- |
| Logic without a view | `Component.define(...).logic(...)` | Yes | Takes `init`, `update`, `subscriptions`, `head`. Finished by `Html.component`, `OpenTui.component` or `Native.component`. |
| State a component owns | the Model, `$.evolve`, `UiStruct` | Yes | One owner per value: a prop, the Model, or an Atom. |
| I/O | `Command.Service`, `Command.make` | Yes | Commands are data in `update`; their Layers carry the services. |
| Data loading | `Query`, `QueryPersistence` | Yes | Declared on the definition, so the logic owns it. |
| State shared across components | `UiAtom.share`, `UiAtom.family` with `reads`, over `effect/reactivity` Atoms | Yes | The logic may `reads`. Only headless components may `shares`. |
| Routes and screens | `Route`, `Router`, `RouterStack` | Yes | Web uses `BrowserRouter`, iOS `NativeRouter`, the terminal `RouterStack` with an in-memory history. |
| Validation and forms | `Validation`, `UiSchema` | Yes |  |
| Markup, focus, refs | `effect/ui/html`, `HtmlCommand` | Web only | Host Commands go in the host's `update`. |
| Accessible behaviour (Dialog, Menu, Tabs, Select, Field) | `effect/ui/kit` | Web only | 49 of its 57 modules import the HTML host. |
| Terminal elements and keys | `@effect/ui-opentui` 4.2.1 | Terminal | `box`, `text`, `input`, `select`, `scrollbox`, `code`, `diff`, `markdown`; global shortcuts. |
| Native views | `@effect/ui-native` 4.2.1 | iOS and Android | `view`, `text`, `scroll`, `input` plus a kit: `Pressable`, `Modal`, `Drawer`, `Glass`, `SFSymbol`, `Segmented`, `Stack`, `VirtualList`. |
| Tests without a host | `Story`, `Story.explore`, `Story.check` in `effect/ui/testing` | Yes | Drive `update`, resolve Commands by hand, search message orders. |
| Tests with a host | `HtmlScene`, `HtmlPlay`; `TestOpenTuiEvents`, `OpenTuiPlay`, `OpenTuiTest`; `TestDevice` | Per host |  |
| Devtools | `@effect/ui-devtools` 4.2.0 | Web, React Native | Message log, replayable with `Story.fromLog`. |

Three rules from the source shape the plan. A logic can't `shares` or have `parts`. A host can add its own messages and Model fields, but not props, queries, `reads`, slots or events. A host's handler for a shared message runs after the logic's, on the Model the logic returned.

## What goes in component.logic and what goes in a view

The test for any line of code: would it be the same on a phone, in a terminal and in a browser? If yes, it belongs in the logic.

| Concern | `<Name>.logic.ts` | `<Name>.web.ts`, `.native.ts`, `.tui.ts` |
| --- | --- | --- |
| Props, Model, message and event Schemas | All of them | Extra Model fields and messages only that surface has, such as `RequestedQuit` in the terminal |
| Variants | One Schema per axis (`density: "inline" or "block"`) | How each value looks: a data attribute and CSS on the web, a style object on iOS and in the terminal |
| Rules (`init`, `update`) | Every state change and every decision | Follow-ups that need the surface: move focus, scroll, dismiss the keyboard, quit |
| I/O | `Command.Service` classes and their Layers over our services | None. The surface's entry provides the platform Layers (HTTP client, storage, router) |
| Data | Queries declared on the definition | None |
| Derived values | Pure functions of props and Model (`sentence`, `choices`, `canUndo`) | Read them; never recompute |
| Subscriptions | Timers, the live stream, Atoms | Keyboard shortcuts, window size, app foreground |
| Document head | `head` (tab title, terminal window title) | Surface-only head entries |
| Accessibility | The names and states the view must announce, as derived values | Roles, ARIA and focus order (kit parts on the web, `accessibilityRole` on iOS) |
| Copy | The words the tutor says, from the scene payload | Labels for controls that differ by surface ("Press c to change" against a Change button) |

Three conventions keep views thin:

1. **Name messages after the intent, as you settled on 16 December (Effect question 29): RequestedRaiseLevel, not ClickedRaiseLevel.** `RequestedChange` is a click on the web, `c` in the terminal and a tap on iOS. A message named after a gesture (`ClickedChange`) forces a second message per surface. The rule also covers messages only one surface has, such as RequestedQuit in the terminal. Command results are named for their outcome, such as SucceededCorrection and FailedCorrection.
2. **Derived values live in the logic file as plain exported functions.** Views and tests read the same `sentence(props, model)`, so a wording change can't drift between surfaces.
3. **Surface follow-ups go in the host's `update`, keyed by the shared tag.** The web view's `RequestedChange: ($) => $.run(HtmlCommand.focus(...))` runs after the logic opened the choices, so the logic never knows about focus.

## Compound and variant components

Components come in three kinds, and only the stateful two get a logic file. The component plan running beside this one can tag each component with its kind, its variant axes and the surfaces it needs.

| Kind | Example | Logic file | Each surface has |
| --- | --- | --- | --- |
| Primitive | `Stack`, `Text`, `Pressable`, `Caption` | No | A view function with the same name and the same option type |
| Stateful component | `StatedGuess`, `AskBar`, `LevelMeter` | Yes | A host view over the logic |
| Compound component | `SessionStage` with its caption, map, step dots and ask bar | Yes, on the root | A host view for the root, plus part functions it composes |

**Primitives share their option types, not their code.** A host-free `primitives/options.ts` declares `PressableOptions<M>` once (`emphasis`, `size`, `pressed`, `onPress`). The web keeps today's decorators over the kit `Button`, iOS wraps the native kit `Pressable`, and the terminal draws a labelled shortcut, since it has no pointer. Compositions then read the same on every surface.

**Variants are Schemas in the logic, mapped per surface.** This plays the part of shadcn's `cva`. The logic exports `StatedGuessVariant = { density: Schema.Literals(["inline", "block"]) }` and never branches on it. The web view writes `data-density` and the design system's CSS styles it, as the decorators already do. iOS and the terminal keep a typed table, `{ inline: {...}, block: {...} } satisfies Record<Density, Style>`, so adding a variant value fails to compile until every surface styles it.

**Compound components keep their state in the root's logic.** The shadcn shape of `Root`, `Trigger` and `Content` maps onto effect/ui in four ways, in this order of preference:

1. **Part functions.** Each surface exports its parts beside the root, as `Stage.Caption(h, ...)` or `Stage.Dots(h, ...)`. A part takes `h` and the root's derived values and returns markup. It keeps no state.
2. **Slots.** The logic declares slot names, such as `actions`. A parent on any surface fills them with its own content, which is how a caller adds to a component without the component knowing.
3. **Bound children.** A part with its own state, such as each item's menu, is a child component with its own logic, bound in the definition's `children` and placed by the root's view.
4. **Atoms.** Two parts placed apart that must agree read one `UiAtom.share` or `UiAtom.family` through `reads`. This is host-free, unlike `shares`.

Headless `parts` over `effect/ui/kit` stay available, but only inside a web view. The item menu is the example: on the web it is the kit `Menu`, on iOS a native `Modal` sheet, and in the terminal a `select`. All three send the same `PickedAction` message to the same logic.

## How the same logic drives web, iOS and the terminal

Each surface is a separate app with its own entry file, router and platform Layers. They share the domain, the services, the Commands and every `.logic.ts` file. Versions below were read from npm on 15 December 2026.

|  | Web | iOS | Terminal |
| --- | --- | --- | --- |
| Host | `effect/ui/html` in effect 4.2.1 | `@effect/ui-native` 4.2.1 | `@effect/ui-opentui` 4.2.1 |
| Underneath | The DOM, with SSR from the server | React Native Fabric, no React, `react-native` 0.88 or later with the New Architecture and Hermes | `@opentui/core` 0.9.18 through FFI |
| Runs on | Any browser | iPhone and iPad via Expo 58 (prebuild, then EAS or Xcode to TestFlight) | Bun 1.3.14 or later, or Node 26.4 or later with `--experimental-ffi` |
| Stability | effect/ui is marked experimental | Marked experimental, first released two weeks ago | Host 4.2.1, but `@opentui/core` is before 1.0 |
| Ready to build on | Yes, today | Yes for a first app, with the gaps in the last section | Yes for text-first screens |

**Web** stays as the system design doc has it: `Html.component`, the kit and the design-system decorators, with server rendering through the Vite host.

**iOS** uses the native host. It renders real UIKit views through Fabric, so the app feels native, and its kit already has `Pressable`, `Modal`, `Drawer`, `Segmented`, `SFSymbol`, `Glass`, stack navigation with swipe-back, `VirtualList` and keyboard handling. Networking goes through `NativeHttpClient` and the WebSocket module in `@effect/ui-native/networking`. A Swift view can be mounted with `Native.hostedView` where the kit lacks something. The fallback, if the native host proves too young, is to wrap the web app in a WebView shell such as Capacitor. The logic files would not change either way, which is the point of this split.

**The terminal** gets a full Bun app built on OpenTUI's boxes, text, `select`, `input`, `textarea`, `markdown` and `code` elements, with `OpenTuiSubscription.shortcuts` for keys. Every component gets a terminal view, and charts, diagrams and pictures get text forms. It ships through npm and runs with `bunx`. A single compiled binary from `bun build --compile` may work but I didn't check it.

**Each surface says what it can show.** A host-free `Surface` service, provided by each app, answers questions such as whether this surface can render free-form HTML artifacts, rich diagrams or images. The agent reads it when it plans a scene, so it never sends the terminal something only a browser can draw. Scene payloads stay host-free Schemas, with one renderer per surface.

## Testing logic without a view

Most tests run against the logic alone, so they are fast and cover all three surfaces at once. Each surface then keeps a few tests of its own wiring.

| Layer | Tool | Needs | What it proves |
| --- | --- | --- | --- |
| Logic | `Story.make`, `send`, `expectExact`, `resolve`, `emitted` | Nothing but effect | Each message gives the right Model, Commands and events. An event the test does not acknowledge fails it. |
| Logic, every order | `Story.explore` with an invariant, or `Story.check` | Nothing but effect | No order of messages and Command results breaks a rule, such as "the shown reading is always one of the offered readings". A failure comes with a replay script. |
| Commands | Plain Effect tests over in-memory service Layers | Nothing but effect | `SaveCorrection` turns a success or a `GuessError` into the right message. |
| Web view | `HtmlScene`, `HtmlPlay` | Nothing but effect, since they simulate the browser host's events | Clicks and keys send the right messages, disabled controls throw, forms submit with the right fields. |
| Terminal view | `TestHost` with `TestOpenTuiEvents`, or `OpenTuiPlay` | Plain Node, no FFI | Key presses send the right messages and change the mode. |
| Terminal frames | `OpenTuiTest` | Bun, for FFI | What the screen looks like, frame by frame. |
| iOS view | `TestDevice` and its Play helpers | `flow-remove-types` and `sucrase` | Presses and layout on a simulated device tree. |
| Bug reports | `Story.fromLog` | A recorded message log | A log from any surface replays as a logic test. |

In the sketch, the logic tests and `Story.explore` ran on plain Node in well under a second, and the terminal key test ran on plain Node with no FFI. I didn't run the web view in a DOM or the iOS view at all, because the second needs React Native installed.

One rule follows from this: a behaviour that exists on every surface is tested once, in the logic test. A per-surface test only checks that the view sends the right messages and shows the right state.

## File layout and naming

Shared UI moves into a package that every app imports. Each app keeps only its entry, its pages and its platform Layers.

```
packages/ui/src/
  domain/                     Schemas: Guess, Reading, Skill, Scene
  services/                   host-free services: Guesses, TutorClient, Surface
  primitives/
    options.ts                option types shared by every surface
    web.ts  native.ts  tui.ts one set of primitive view functions per surface
  tokens/                     tokens.ts, plus generated css, native and tui tables
  components/
    stated-guess/
      StatedGuess.logic.ts     definition, messages, events, variants, Commands, update
      StatedGuess.web.ts       Html view
      StatedGuess.native.ts    iOS view
      StatedGuess.tui.ts       terminal view
      StatedGuess.test.ts      Story tests of the logic
      StatedGuess.tui.test.ts  per-surface wiring tests, one file per surface
apps/web/    Vite and SSR entry, web router, pages, browser Layers
apps/ios/    Expo app, NativeApp.register, native router, pages, device Layers
apps/tui/    Bun entry, terminal router, screens, terminal Layers
```

**Names.** A logic file exports `StatedGuessLogic`, `StatedGuessMessage`, `StatedGuessEvents`, `StatedGuessVariant`, its Commands and their host-free Layers. The surface files export `StatedGuess` for the web, `StatedGuessNative` and `StatedGuessTui`, each with its dependencies provided through `Component.provide`, and a `NoDeps` version for tests and stories.

**Commands live in the logic file**, or beside it when several components share one. They never live in a surface folder, because every surface runs the same Command. Commands that only call the tutor's web API come from UiHttpApi.CommandService, as you settled in Effect question 4. It is host-free, so iOS and the terminal use the same Commands with their own HTTP client Layer. The sketch's hand-written SaveCorrection stands in for one of these.

**Routes are shared, routers are not.** The route Schemas go in `packages/ui`. Each app builds its own router, since the web uses URLs, iOS a swipe stack and the terminal a screen stack.

**A lint rule keeps the split honest.** A `.logic.ts` file may not import `effect/ui/html`, `effect/ui/kit`, `@effect/ui-native` or `@effect/ui-opentui`. Effect already refuses `shares` and `parts` in logic, so the rule only has to catch imports.

## Worked example: the stated-guess control

I built the stated guess from the design decisions ("I read your example as half knowing", with Change, Why and Undo) as one logic file and three views. The whole sketch is in the project files at `research/effect-ui-logic/sketch`: eight TypeScript files, of which the component's own six come to about 375 lines.

**The logic** holds the Model, the messages, the one event, the variant, the save Command and the rules. A correction is optimistic: the new reading shows at once, the save runs, and a failure puts the old reading back with the error. Only one save runs at a time, and Undo saves the previous reading.

```ts
export const StatedGuessLogic = StatedGuessDef.logic({
  init: ($) => ({ mode: "stated", shown: $.props.guess.picked, previous: null, saving: false, error: null }),
  update: {
    RequestedChange: ($) => $.evolve({ mode: "choosing", error: null }),
    PickedReading: ($, { readingId }) =>
      readingId === $.model.shown || $.model.saving
        ? $.evolve({ mode: "stated" })
        : $.evolve({ mode: "stated", shown: readingId, previous: $.model.shown, saving: true, error: null })
          .run(SaveCorrection.make({ guessId: $.props.guess.id, readingId })),
    SucceededCorrection: ($, { readingId }) =>
      $.evolve({ saving: false }).emit(StatedGuessEvents.Corrected({ guessId: $.props.guess.id, readingId })),
    FailedCorrection: ($, { reason }) =>
      $.evolve({ shown: $.model.previous ?? $.props.guess.picked, previous: null, saving: false, error: reason })
    // CancelledChange, RequestedWhy, DismissedWhy and RequestedUndo as in the sketch
  }
})
```

**The three views** read the same derived values (`sentence`, `choices`, `canUndo`) and send the same messages. Only the gesture differs.

```ts
// Web: a design-system Pressable, plus focus handling the logic can't know about
Pressable(h, { size: "small", emphasis: "bare", onPress: M.RequestedChange() }).ref(ChangeButton).children("Change")
update: { RequestedChange: ($) => $.run(HtmlCommand.focus(FirstReading, () => Component.noop)) }

// Terminal: a key shortcut and a select list
model.mode === "stated" && { key: "c", message: M.RequestedChange() }
h.select.options(...).on("itemSelected", ({ index }) => M.PickedReading({ readingId: options[index]?.id ?? model.shown }))

// iOS: a native Pressable pill
pill("Change", M.RequestedChange())
```

**What I checked.**

- TypeScript 5.9.3 in strict mode type-checks all eight files against effect 4.2.1, `@effect/ui-opentui` 4.2.1, `@effect/ui-native` 4.2.1 and `@opentui/core` 0.9.18, with no errors.
- I planted one mistake in each of the logic, the web view, the terminal view and the iOS view: a wrong mode name, an option the web `Pressable` doesn't take, a wrong colour type and a wrong font size type. The compiler caught all four.
- The Story tests pass: the optimistic correction, the revert on failure with the `Corrected` event acknowledged, and an explored invariant that the shown reading is always offered and at most one save is pending, to a depth of six steps.
- To make sure exploring really checks, I broke the invariant on purpose, and it failed with a replay script.
- The terminal test mounts the terminal view on plain Node without FFI, presses `c` and sees the readings open, then presses Escape and sees them close.

I didn't render the web view in a browser or run the iOS view on a device or simulator, so how they look is unchecked.

## What changes in the existing docs and sketches

I haven't edited any of these. They are the changes I'd make once you agree with the plan.

**System design doc**

- **Stack table:** pin effect 4.2.1 instead of 4.2.0, and add `@effect/ui-native` 4.2.1, `@effect/ui-opentui` 4.2.1, `@opentui/core` 0.9.x, React Native 0.88 or later, Expo 58 and Bun 1.3.14 or later. Alchemy's peer range accepts 4.2.1.
- **Repository layout:** add `packages/ui`, `apps/ios` and `apps/tui` beside `apps/web`.
- **Frontend folder layout:** move `domain`, `services`, `queries`, `commands`, `kit` and `components` from `apps/web/src` into `packages/ui/src`, using the layout above.
- **SkillPage sketch:** split it into `SkillPage.logic.ts` and a web view, as the example above does.
- **"If Effect UI ever has to go":** add that logic files are the part that would survive a change of host, since they hold no markup.
- **Lint rules:** add the rule that logic files import no host.
- **Sign-in:** the web uses cookie sessions, which suit neither iOS nor the terminal. iOS would use bearer tokens, with the magic link opening the app through a deep link. The terminal would use a personal token or a device sign-in flow. The `stp_` personal tokens the doc already has could serve the terminal.
- **Milestones:** add an iOS milestone and a terminal milestone after the web milestone that ships the session flow.

**Interface doc**

- Add the `Surface` capabilities, so the agent knows what each surface can show.
- Replace free-form HTML artifacts with the `Scene` block format described in the last section.

**Design system**

- Add `primitives/options.ts` with the shared option types, and keep today's decorators as the web set.
- Add iOS and terminal primitive sets with the same names.
- Generate per-surface token tables from `tokens.ts`.
- Make the `Guess` primitive the web view of `StatedGuess`, and turn the reference page's session state into `SessionStage.logic.ts`.

**Effect sketches in research:** bump them to effect 4.2.1.

## Risks per surface, and decisions for you

**Risks**

| Surface | Main risks | What softens them |
| --- | --- | --- |
| All | effect/ui is marked experimental, so names can change even in a patch release. | Pin exact versions and upgrade on purpose. Logic files use the smallest part of the API. |
| Web | Few new risks, since the web plan stays as it is. |  |
| iOS | The native host is marked experimental and is two weeks old. Its kit has no WebView, so free-form HTML artifacts can't show without a Swift view. Any third-party module that imports `react-native` pulls React in, which takes the bundle from about 410 KB to about 1.2 MB. Expo Go lacks one native piece, so testing needs a development build. Cookie sign-in won't carry over. | The web-wrapper fallback needs no logic changes. A Swift `WKWebView` can be mounted through `Native.hostedView`. Choose native modules with care. |
| Terminal | `@opentui/core` is before 1.0. It needs Bun, or Node with an experimental flag. It can't show free-form HTML artifacts, pictures or rich diagrams. | Keep the terminal to text-first screens and link out to the web for the rest. Key tests run without FFI. |

**Decisions you made on 16 December 2026**

1. **iOS uses Effect's native host.** Wrapping the web app stays only as a fallback if the host proves too young.
2. **The full component set ships on every surface**, including full sessions on iOS and a full terminal app.
3. **Everything should feel native, artifacts included.** The next section says how.
4. **The terminal app uses Effect's own terminal host**, `@effect/ui-opentui`, on Bun. We won't build a host of our own.

## Artifacts composed once, rendered natively everywhere

This works if an artifact is data, not code. The agent writes a host-free `Scene`: a Schema of blocks drawn from our component set, such as prose, a stated guess, a worked example, a choice, a number line, a table, a chart, a diagram, code and an image. The server checks it against the Schema. Each surface has a `SceneView` that maps every block to its own view of that component, and interactive blocks run the same `.logic.ts` files, so a beat behaves the same everywhere.

The agent should not write Effect UI code to run on the device. Running downloaded code on iOS is a security risk and invites App Store trouble, and generated code would still need a view per surface.

**Limits.**

- **iOS:** the native kit has images but no SVG or canvas. Charts and diagrams need a native drawing view mounted with `Native.hostedView`, such as Swift Charts or Core Graphics, or must be built from plain views.
- **Terminal:** charts and diagrams have to be drawn in text, and maths shows as plain text. OpenTUI's core can decode images, but the Effect terminal host has no image element, so a picture needs a custom element or a link to the web. I haven't checked how well terminal images work.
- **Free-form HTML:** it can't be native anywhere but the web. I suggest dropping it, or keeping it as a web-only escape hatch with a WebView on iOS.

**Recommendation.** Make the `Scene` the only artifact format, grow its blocks as lessons need them, and let the `Surface` service tell the agent which blocks a surface draws in a simpler form.
