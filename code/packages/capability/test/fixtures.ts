import { Context, DateTime, Effect, Layer, Schema, Stream } from "effect"
import { HttpApiMiddleware, HttpApiSchema } from "effect/http-api"
import { McpSchema } from "effect/ai"
import { defineContract, EndpointScope, modelText, NoInput, toHttpApi, toToolkit } from "../src/index.ts"

/** Who is calling: provided per request, like a principal. */
export class Caller extends Context.Service<Caller, { readonly name: string }>()(
  "@tutor/capability/test/fixtures/Caller"
) {}

export class Missing extends Schema.TaggedError<Missing, { readonly brand: unique symbol }>()("Missing", {
  id: Schema.String
}) {
  override get message() {
    return `No note ${this.id}. Fix: list the notes first.`
  }
}
export class Malformed extends Schema.TaggedError<Malformed, { readonly brand: unique symbol }>()("Malformed", {
  part: Schema.String
}) {}

export interface Screen {
  readonly forms: boolean
}

export const readNote = defineContract("read_note", {
  description: "One note.",
  scope: "tutor:read",
  input: Schema.Struct({ id: Schema.String }),
  output: Schema.Struct({ id: Schema.String, owner: Schema.String, at: Schema.DateTimeUtcFromMillis }),
  errors: [Missing.pipe(HttpApiSchema.status(404))],
  annotations: { title: "Read a note", readOnly: true },
  dependencies: [Caller],
  http: { method: "GET", path: "/notes/:id" },
  mcp: {
    exposed: true,
    meta: { "ui/resourceUri": "ui://note" },
    toModelOutput: (note) => modelText(`note ${note.id} of ${note.owner}`)
  }
})

export const searchNotes = defineContract("search_notes", {
  description: "Notes by word.",
  scope: "tutor:read",
  input: Schema.Struct({ word: Schema.String, limit: Schema.optional(Schema.Int) }),
  output: Schema.Struct({ words: Schema.Array(Schema.String) }),
  errors: [],
  annotations: { title: "Search notes", readOnly: true },
  dependencies: [],
  http: { method: "GET", path: "/notes" }
})

export const dropNote = defineContract("drop_note", {
  description: "Deletes a note, once its owner says so.",
  scope: "tutor:manage",
  input: Schema.Struct({ id: Schema.String, at: Schema.DateTimeUtcFromMillis }),
  output: Schema.Struct({ dropped: Schema.Boolean }),
  errors: [Missing.pipe(HttpApiSchema.status(404))],
  annotations: { title: "Drop a note", readOnly: false, destructive: true },
  dependencies: [Caller],
  http: { method: "POST", path: "/notes/drop" },
  mcp: { exposed: true, usesElicitation: true, visibleWhen: (screen: Screen) => screen.forms }
})

/** Its path names one field of its input, and its body carries the others. */
export const renameNote = defineContract("rename_note", {
  description: "Renames a note.",
  scope: "tutor:write",
  input: Schema.Struct({
    id: Schema.String,
    title: Schema.String,
    at: Schema.optionalKey(Schema.DateTimeUtcFromMillis)
  }),
  output: Schema.Struct({ id: Schema.String, title: Schema.String }).pipe(HttpApiSchema.status(201)),
  errors: [Missing.pipe(HttpApiSchema.status(404))],
  annotations: { title: "Rename a note", readOnly: false },
  dependencies: [],
  http: { method: "PATCH", path: "/notes/:id" }
})

/** Answers with nothing but a status. */
export const forgetNote = defineContract("forget_note", {
  description: "Forgets a note.",
  scope: "tutor:write",
  input: Schema.Struct({ id: Schema.String, quietly: Schema.optional(Schema.Boolean) }),
  output: HttpApiSchema.NoContent,
  errors: [Missing.pipe(HttpApiSchema.status(404))],
  annotations: { title: "Forget a note", readOnly: false },
  dependencies: [],
  http: { method: "DELETE", path: "/notes/:id" }
})

/** Answers with events, one at a time. */
export const followNote = defineContract("follow_note", {
  description: "Each word of a note as it comes.",
  scope: "tutor:write",
  input: Schema.Struct({ id: Schema.String, words: Schema.Int }),
  output: HttpApiSchema.StreamSse({ data: Schema.Struct({ word: Schema.String, at: Schema.DateTimeUtcFromMillis }) }),
  errors: [Missing.pipe(HttpApiSchema.status(404))],
  annotations: { title: "Follow a note", readOnly: true },
  dependencies: [Caller],
  http: { method: "POST", path: "/notes/:id/follow" }
})

/** Fills a group the tests say nothing about. */
const filler = <const Name extends string>(name: Name) =>
  defineContract(name, {
    description: "Nothing.",
    scope: "tutor:write",
    input: Schema.Struct({}),
    output: Schema.Struct({}),
    errors: [],
    annotations: { title: name, readOnly: false },
    dependencies: [],
    http: { method: "POST", path: `/${name}` }
  })
const transcripts = filler("transcripts")

export const countJobs = defineContract("count_jobs", {
  description: "How many jobs there are.",
  scope: "tutor:read",
  input: NoInput,
  output: Schema.Struct({ jobs: Schema.Int }),
  errors: [],
  annotations: { title: "Count jobs", readOnly: true },
  dependencies: [],
  http: { method: "GET", path: "/jobs" },
  mcp: { exposed: true }
})

export const question = new McpSchema.InputRequired({
  inputRequests: {
    sure: {
      method: "elicitation/create",
      params: { mode: "form", message: "Sure?", requestedSchema: { type: "object", properties: {} } }
    }
  },
  requestState: "signed"
})

export class DecodeErrors extends HttpApiMiddleware.Service<DecodeErrors>()("test/DecodeErrors", {
  error: Malformed.pipe(HttpApiSchema.status(422))
}) {
  static readonly layer = HttpApiMiddleware.layerSchemaErrorTransform(DecodeErrors, (error) =>
    Effect.fail(new Malformed({ part: error.kind }))
  )
}

export class Refused extends Schema.TaggedError<Refused, { readonly brand: unique symbol }>()("Refused", {
  needed: Schema.String
}) {}
/** Turns everyone away from what needs the manage scope, unless their name is ann. */
export class Authorize extends HttpApiMiddleware.Service<Authorize, { requires: Caller }>()("test/Authorize", {
  error: Refused.pipe(HttpApiSchema.status(403))
}) {
  static readonly layer = Layer.succeed(Authorize, (answer, { endpoint }) =>
    Effect.gen(function* () {
      const needed = Context.get(endpoint.annotations, EndpointScope)
      const { name } = yield* Caller
      return yield* needed === "tutor:manage" && name !== "ann" ? Effect.fail(new Refused({ needed })) : answer
    })
  )
}

/** Whoever the request says it's from, before anyone has checked. */
export class Claimed extends Context.Service<Claimed, { readonly name: string }>()(
  "@tutor/capability/test/fixtures/Claimed"
) {}
export class SignedIn extends HttpApiMiddleware.Service<SignedIn, { provides: Caller; requires: Claimed }>()(
  "test/SignedIn"
) {
  static readonly layer = Layer.succeed(SignedIn, (answer) =>
    Claimed.use((claimed) => Effect.provideService(answer, Caller, claimed))
  )
}
export class Visitor extends HttpApiMiddleware.Service<Visitor>()("test/Visitor") {
  static readonly layer = Layer.succeed(Visitor, (answer) => answer)
}

/** Needs nobody signed in, so nothing gives it a caller. */
export const greet = defineContract("greet", {
  description: "Says hello.",
  scope: "tutor:read",
  input: NoInput,
  output: Schema.Struct({ hello: Schema.String }),
  errors: [],
  annotations: { title: "Greet", readOnly: true },
  dependencies: [],
  http: { method: "GET", path: "/hello" }
})

export const groups = {
  open: [greet],
  read: [readNote, searchNotes],
  write: [renameNote, forgetNote, followNote],
  manage: [dropNote],
  jobs: [countJobs],
  transcripts: [transcripts]
} as const
export const Api = toHttpApi(groups, {
  decodeErrors: DecodeErrors,
  authorize: Authorize,
  signedIn: SignedIn,
  visitor: Visitor
})
export const Tools = toToolkit([readNote, dropNote, countJobs])

export const ReadNote = readNote.layer(({ id }) =>
  Effect.gen(function* () {
    const caller = yield* Caller
    if (id === "gone") return yield* new Missing({ id })
    if (id === "bug") return yield* Effect.die(new Error("secret detail"))
    return { id, owner: caller.name, at: yield* DateTime.now }
  })
)
export const SearchNotes = searchNotes.layer(({ limit, word }) =>
  Effect.succeed({ words: Array.from({ length: limit ?? 1 }, () => word) })
)
export const DropNote = dropNote.layer(({ id }) =>
  id === "ask" ? Effect.fail(question) : Effect.succeed({ dropped: true })
)
const nothing = () => Effect.succeed({})
export const Notes = Layer.mergeAll(
  greet.layer(() => Effect.succeed({ hello: "anyone" })),
  ReadNote,
  SearchNotes,
  DropNote,
  renameNote.layer(({ id, title }) =>
    id === "gone" ? Effect.fail(new Missing({ id })) : Effect.succeed({ id, title })
  ),
  forgetNote.layer(({ id }) => (id === "gone" ? Effect.fail(new Missing({ id })) : Effect.void)),
  followNote.layer(({ id, words }) =>
    Effect.gen(function* () {
      if (id === "gone") return yield* new Missing({ id })
      const at = yield* DateTime.now
      return Stream.range(1, words).pipe(
        // Read as the stream runs, after the handler has answered.
        Stream.mapEffect((n) => Effect.map(Caller, ({ name }) => ({ word: `${name} ${n}`, at }))),
        Stream.provideContext(yield* Effect.context<Caller>())
      )
    })
  ),
  countJobs.layer(() => Effect.succeed({ jobs: 3 })),
  transcripts.layer(nothing)
)
