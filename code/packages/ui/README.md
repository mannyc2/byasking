# @tutor/ui

The tutor's components: pieces that mean something in a lesson, built from the primitives in `@tutor/design-system`.

| Import             | What's in it                                                                        |
| ------------------ | ----------------------------------------------------------------------------------- |
| `@tutor/ui/logic`  | What each component takes, decides and says. Imports no host, so every surface can. |
| `@tutor/ui/web`    | The components as HTML. A page that uses them also loads `@tutor/ui/ui.css`.        |
| `@tutor/ui/native` | The same names as iOS views.                                                        |

A component is a folder with `name.logic.ts`, `name.web.ts` and `name.native.ts`. To add one, write all three, export them, and show it in the gallery (`docs/artifacts/component-gallery.md`). `test/contract.test.ts` fails if a surface is missing one, or if a `c-` class has no style or no use.

Rules they share:

- **The page owns the data.** A component takes values and sends what the learner did. It never loads or saves. It keeps a model only for what nothing else needs, such as whether the choices are out.
- **Words are decided once.** Labels, sentences and what can be pressed come from the logic file, so the surfaces can't drift.
- **A `key` is unique in the component that draws it,** not only among its siblings.
