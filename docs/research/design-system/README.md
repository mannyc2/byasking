# Socratic tutor design system (v0.2)

**The code now lives in `code/packages/design-system`.** `src/` here is the v0.4 original, kept for its reference page. `DECISIONS.md` is still where decisions go.

Tokens and composable primitives for the tutor's Effect UI app (effect 4.2.0).

- `src/tokens.ts`: colours (neutrals and signals, light and dark), type roles, space, radius, motion, layout.
- `src/css.ts`: generates the CSS variables and the `p-` primitive styles.
- `src/primitives/`: layout, text, action, signal, stage, clock.
- `src/reference/`: the living reference page (server-rendered, hydrated).
- `dist/tutor.css` for the app, `dist/tutor-artifact.css` for sandboxed artifacts, `reference/index.html` for the page.
- `look-and-feel-v2/`: the type and colour options canvas.
- `v0.1/`: the first attempt, kept for reference.

Commands: `npm run typecheck`, `npm run css`, `npm run reference`, `npm run contrast`, `npm run lint` (bans values joined by a separator, such as "15/21 · 500 · ui").
Decisions and sources: `DECISIONS.md`.
