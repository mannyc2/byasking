import { Context, DateTime, Effect, Layer, Schema } from "effect"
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
const [write, transcripts] = [filler("write"), filler("transcripts")]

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

export const groups = {
  read: [readNote, searchNotes],
  write: [write],
  manage: [dropNote],
  jobs: [countJobs],
  transcripts: [transcripts]
} as const
export const Api = toHttpApi(groups, { decodeErrors: DecodeErrors, authorize: Authorize })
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
  ReadNote,
  SearchNotes,
  DropNote,
  write.layer(nothing),
  countJobs.layer(() => Effect.succeed({ jobs: 3 })),
  transcripts.layer(nothing)
)
