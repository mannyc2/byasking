import { toToolkit } from "@tutor/capability"
import { describe } from "./describe.ts"
import { tutorCapabilities } from "./handlers.ts"
import { LearnerStore } from "./LearnerStore.ts"
import { CurrentPrincipal } from "./principal.ts"

/** The MCP tools. CurrentPrincipal and LearnerStore are request-level: the router provides them after auth. */
export const TutorTools = toToolkit(tutorCapabilities, { describe, dependencies: [CurrentPrincipal, LearnerStore] })
