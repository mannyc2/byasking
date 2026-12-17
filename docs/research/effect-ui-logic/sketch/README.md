# Stated guess: one logic file, three views

A type-checked sketch for the plan doc "Socratic tutor: component logic and surfaces".

- `src/components/stated-guess/StatedGuess.logic.ts`: the logic. Imports no host.
- `StatedGuess.web.ts`, `StatedGuess.native.ts`, `StatedGuess.tui.ts`: one view per surface.
- `StatedGuess.test.ts`: Story tests of the logic, including `Story.explore`.
- `StatedGuess.tui.test.ts`: terminal key test, runs on plain Node without FFI.
- `src/domain/Guess.ts`, `src/services/Guesses.ts`: the domain and the one service, with an in-memory Layer.

Versions: effect 4.2.1, @effect/ui-opentui 4.2.1, @effect/ui-native 4.2.1, @opentui/core 0.9.18, TypeScript 5.9.3.

Checked on 15 December 2026: `tsc -p .` is clean; both test files pass with
`node --experimental-strip-types`. The web view imports `Pressable` and `row` from
`research/design-system/src/primitives` by relative path. The web and iOS views were
not rendered.
