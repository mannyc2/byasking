# @tutor/design-system

The tokens and primitives every surface is built from. Each primitive has one contract and a view per surface.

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

`src/web/session.ts` is the exception: its pieces are moving to the components package, which will give them their iOS views.

After changing `tokens.ts` or `css.ts`, run `pnpm --filter @tutor/design-system run css`. Colours, the accepted designs and the reasons behind them are in `docs/research/design-system/DECISIONS.md`.

The iOS app has to bundle the three font families named in `tokens.ts`.
