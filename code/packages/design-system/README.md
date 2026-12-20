# @tutor/design-system

The tokens and primitives every surface is built from. Each primitive has one contract and a view per surface. The tutor's own components are built from these, in `@tutor/ui`.

| Import                         | What's in it                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `@tutor/design-system/options` | What each primitive takes and means. Imports no host, so component logic can use it. |
| `@tutor/design-system/web`     | The primitives as HTML, styled by `tutor.css`.                                       |
| `@tutor/design-system/native`  | The same names as iOS views, styled by `src/native/theme.ts`.                        |
| `@tutor/design-system/tokens`  | Colours, type, space, radius and motion as plain values.                             |

To add or change a primitive:

1. Put its options in `src/options/`.
2. Write both views under the same name. `test/contract.test.ts` fails if one is missing.
3. Show it in the gallery on both surfaces (`docs/artifacts/component-gallery.md`).

Some rules the views share:

- **The page owns the state.** A field's value, the open tab and whether a dialog is open all come in as options, and a press sends a message. Nothing keeps its own copy.
- **Closing is a request.** `Dialog` stays open until the page says otherwise, and while it's `locked` it doesn't even ask. A `Sheet` can't refuse, because a swipe has already closed it on iOS.
- **iOS has no live regions.** A view that has to be heard draws `Announce`, which asks VoiceOver to speak.

## Not on iOS yet

`DateField`, `TimeField`, `SelectField`, `Slider`, `FileDrop` and `shortcuts` are web only. So is the half height of a `Sheet`, which is always full height on iOS. The system has all of these, but `@effect/ui-native` doesn't wrap them, so they need a small Swift module, built and tried on a Mac. `test/contract.test.ts` holds the list.

`Menu` is on iOS, as a card of ours at the foot of the screen. The system's own menu needs the same Swift module.

## Styles

The web stylesheet is written in `src/css.ts` and, by family, in `src/styles/`. After changing those or `tokens.ts`, run `pnpm --filter @tutor/design-system run css`; `test/css.test.ts` fails while the built files are behind. Every colour pair is checked against WCAG in both themes by `test/contrast.test.ts`, from the list in `src/contrast.ts`. Dark mode is never the default: the page sets `data-theme="dark"`, or `data-theme="system"` to follow the system. Colours, the accepted designs and the reasons behind them are in `docs/research/design-system/DECISIONS.md`.

The iOS app has to bundle the three font families named in `tokens.ts`.
