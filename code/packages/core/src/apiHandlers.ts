import { Layer } from "effect"
import { serveHttpApi } from "@tutor/capability"
import { DecodeErrors, RequireScope, TutorApi } from "./api.ts"
import { apiContracts } from "./capabilities/index.ts"

/** The server side of `TutorApi`. It still needs the capabilities, and the services each request brings. */
export const TutorApiHandlers = serveHttpApi(TutorApi, apiContracts).pipe(
  Layer.provideMerge(Layer.mergeAll(DecodeErrors.layer, RequireScope.layer))
)
