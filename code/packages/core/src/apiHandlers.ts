import { Layer } from "effect"
import { serveHttpApi } from "@tutor/capability"
import { DecodeErrors, RequireScope, TutorApi } from "./api.ts"
import { apiContracts } from "./capabilities/contracts.ts"
import { AnyVisitor, SignedIn } from "./signIn.ts"

/** The server side of `TutorApi`. It still needs the capabilities, and `Callers` for each request. */
export const TutorApiHandlers = serveHttpApi(TutorApi, apiContracts).pipe(
  Layer.provideMerge(Layer.mergeAll(DecodeErrors.layer, RequireScope.layer, SignedIn.layer, AnyVisitor.layer))
)
