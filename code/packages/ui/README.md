# @tutor/ui

The tutor's components: pieces that mean something in a lesson, built from the primitives in `@tutor/design-system`.

| Import             | What's in it                                                                        |
| ------------------ | ----------------------------------------------------------------------------------- |
| `@tutor/ui/logic`  | What each component takes, decides and says. Imports no host, so every surface can. |
| `@tutor/ui/web`    | The components as HTML. A page that uses them also loads `@tutor/ui/ui.css`.        |
| `@tutor/ui/native` | The same names as iOS views.                                                        |

A component is a folder with `name.logic.ts`, `name.web.ts` and `name.native.ts`. To add one, write all three, export them, and show it in the gallery (`docs/artifacts/component-gallery.md`). `test/contract.test.ts` fails if a surface is missing one, or if a `c-` class has no style or no use.

## The kit

Some of the components mean nothing on their own. Screens and the other components are put together from them, so look here before drawing a box, a row or an icon of your own (decision 35).

| Part                                    | What it's for                                                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `Panel`                                 | The one container: a heading, a body, and slots for `lead`, `actions` and `foot`. `flush` runs a list to its edges.              |
| `DataList`                              | Rows. Each can have a `lead`, `meta`, `ends` that line up in columns, and an `act` that stays pressable where the row is a link. |
| `Emblem`, `Avatar`, `Tile`, `BrandMark` | What leads a row or a heading: a course, a person, anything else, the app.                                                       |
| `Badge`, `Meta`                         | A state in a word or two, and small facts on one line.                                                                           |
| `Stats`, `LevelRing`, `SkillStrip`      | Numbers, one level, and a whole course at a glance.                                                                              |
| `CheckList`, `StatusLine`               | What's in something, and how something went.                                                                                     |
| `AuthCard`                              | The card every sign-in page is.                                                                                                  |

`SkillStrip` is in the `dashboard` set and `AuthCard` in `account`. The rest are in `@tutor/ui/web` and `/native`.

## Rules they share

- **The page owns the data.** A component takes values and sends what the learner did. It never loads or saves. It keeps a model only for what nothing else needs, such as whether the choices are out.
- **Words are decided once.** Labels, sentences and what can be pressed come from the logic file, so the surfaces can't drift.
- **A `key` is unique in the component that draws it,** not only among its siblings.
