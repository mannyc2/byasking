import type { CodeMorphSpec } from "../schema.ts"

/** The same function three ways, then used: what can go wrong moves from an argument into the type. */
export const callbackToEffect: CodeMorphSpec = {
  label: "From a callback to a typed error",
  language: "typescript",
  steps: [
    {
      id: "callback",
      title: "A callback",
      caption: "This loads a name and hands it to a callback. Whoever calls it has to remember to check for the error.",
      focusLineIds: ["query", "check"],
      lines: [
        { id: "open", code: "function loadName(id: string, done: Done) {" },
        { id: "query", code: "  db.query(id, (error, row) => {" },
        { id: "check", code: "    if (error) return done(error)" },
        { id: "result", code: "    done(null, row.name)" },
        { id: "inner", code: "  })" },
        { id: "close", code: "}" }
      ]
    },
    {
      id: "gen",
      title: "Effect.gen",
      caption:
        "As an Effect it reads from top to bottom. An error from the query stops it there, with no check to forget.",
      focusLineIds: ["query"],
      lines: [
        { id: "open", code: "const loadName = (id: string) => Effect.gen(function* () {" },
        { id: "query", code: "  const row = yield* db.query(id)", signal: { link: "link1" } },
        { id: "result", code: "  return row.name" },
        { id: "close", code: "})" }
      ]
    },
    {
      id: "tagged",
      title: "A typed error",
      caption: "A name that isn't there is an error of its own now. It shows in the type, so nobody has to guess.",
      focusLineIds: ["class", "fields", "missing"],
      lines: [
        { id: "class", code: "class NoSuchUser extends Schema.TaggedError<NoSuchUser>()(" },
        { id: "fields", code: '  "NoSuchUser", { id: Schema.String }' },
        { id: "class-end", code: ") {}" },
        { id: "gap", code: "" },
        { id: "open", code: "const loadName = (id: string) => Effect.gen(function* () {" },
        { id: "query", code: "  const row = yield* db.query(id)" },
        {
          id: "missing",
          code: "  if (!row) return yield* new NoSuchUser({ id })",
          signal: { link: "link2" },
          annotation: "It stops here, with the id that wasn't found"
        },
        { id: "result", code: "  return row.name" },
        { id: "close", code: "})" }
      ]
    },
    {
      id: "catch",
      title: "Effect.catchTag",
      caption:
        "One tag catches that one error. Which tag goes in the blank? Anything else that fails still gets through.",
      focusLineIds: ["recover"],
      lines: [
        { id: "class", code: "class NoSuchUser extends Schema.TaggedError<NoSuchUser>()(" },
        { id: "fields", code: '  "NoSuchUser", { id: Schema.String }' },
        { id: "class-end", code: ") {}" },
        { id: "gap", code: "" },
        { id: "greet", code: 'const greeting = loadName("ada").pipe(' },
        { id: "hello", code: "  Effect.map((name) => `Hello, ${name}`)," },
        {
          id: "recover",
          code: '  Effect.catchTag("{{tag}}", () => Effect.succeed("Hello, stranger"))',
          slots: [
            {
              id: "tag",
              label: "the tag of the error to catch",
              answer: "NoSuchUser",
              hint: "It's the first thing the class is given, in quotes."
            }
          ]
        },
        { id: "greet-end", code: ")" }
      ]
    }
  ]
}
