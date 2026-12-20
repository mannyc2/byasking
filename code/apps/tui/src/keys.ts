/** Every key the app answers to. The screens bind what's listed here, so the hints can't say anything else. */
import type { OpenTui } from "@effect/ui-opentui"
import { Shortcuts } from "@tutor/design-system/tui"
import { RAISE_KEY } from "@tutor/ui/dashboard/tui"
import type { KeyHint } from "@tutor/ui/session-stage/logic"
import type { TuiRoute } from "./routes.ts"

export const screenKeys = {
  Courses: [
    { key: "/", label: "Search" },
    { key: "n", label: "Start your own" }
  ],
  Course: [
    { key: "s", label: "Start" },
    { key: "m", label: "Map or list" },
    { key: "t", label: "Sources" }
  ],
  Skill: [{ key: RAISE_KEY, label: "Raise the level" }],
  Reader: [
    { key: "/", label: "Jump to a reference" },
    { key: "f", label: "Find words" }
  ]
} as const satisfies { readonly [K in TuiRoute["_tag"]]?: ReadonlyArray<KeyHint> }

type Keyed = keyof typeof screenKeys
type Handlers<K extends Keyed, M> = { readonly [Key in (typeof screenKeys)[K][number]["key"]]: M }

/** Binds a screen's keys while it's the one on top. */
export const ScreenKeys = <M, K extends Keyed>(h: OpenTui.Tags<M>, screen: K, handlers: Handlers<K, M>) => {
  const listed: ReadonlyArray<{ readonly key: keyof Handlers<K, M>; readonly label: string }> = screenKeys[screen]
  return Shortcuts(
    h,
    "keys",
    listed.map(({ key, label }) => ({ key: String(key), label, onPress: handlers[key] }))
  )
}

export const BACK: KeyHint = { key: "Escape", label: "Back" }
export const HELP: KeyHint = { key: "?", label: "Keys" }
export const QUIT: KeyHint = { key: "q", label: "Quit" }

const isKeyed = (tag: TuiRoute["_tag"]): tag is Keyed => tag in screenKeys

/** The line along the foot of a screen. A session lists its own, since they change with every beat. */
export const footKeys = ({ _tag }: TuiRoute, canGoBack: boolean): ReadonlyArray<KeyHint> =>
  _tag === "Session" ? [] : [...(isKeyed(_tag) ? screenKeys[_tag] : []), ...(canGoBack ? [BACK] : []), HELP, QUIT]

const everywhere: ReadonlyArray<KeyHint> = [
  { key: "1", label: "Today" },
  { key: "2", label: "Courses" },
  { key: "3", label: "History" },
  { key: "4", label: "Settings" },
  { key: "Tab", label: "Next thing to press. Arrows work too." },
  { key: "Enter", label: "Press it" },
  { key: "PageDown", label: "Scroll down. Page up scrolls back." },
  BACK,
  HELP,
  QUIT
]

const inSession: ReadonlyArray<KeyHint> = [
  { key: "a", label: "Type an answer. Escape leaves the field." },
  { key: "p", label: "Pause the words, or hear them again" },
  { key: "f", label: "Show all the words" },
  { key: "[", label: "An earlier beat" },
  { key: "]", label: "A later beat" },
  { key: "h", label: "Something harder" },
  { key: "e", label: "Something easier" },
  { key: "j", label: "Just tell me" },
  { key: "c", label: "Change what the tutor took you to mean" },
  { key: "w", label: "Why the tutor thinks so" },
  { key: "o", label: "A diagram in words" },
  { key: "s", label: "The course's sources, at what's cited" }
]

/** Everything that works here, for the card that lists it. In a session, numbers pick a choice first. */
export const allKeys = ({ _tag }: TuiRoute): ReadonlyArray<KeyHint> => [
  ...(_tag === "Session" ? inSession : isKeyed(_tag) ? screenKeys[_tag] : []),
  ...everywhere
]
