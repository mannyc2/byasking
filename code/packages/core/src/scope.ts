import { Schema } from "effect"
import { SCOPES } from "@tutor/capability"

export const Scope = Schema.Literals(SCOPES)
