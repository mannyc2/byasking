import { Effect, Layer, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract, NoInput } from "@tutor/capability"
import { TextRejected } from "@tutor/domain"
import { Declared } from "../declared.ts"
import { isAnthropicKey, KeyStatus, KeyVault } from "../ports/KeyVault.ts"
import { afterSignIn, RecentSignIn } from "../signIn.ts"

// The learner's own model key, from their settings page. An agent's `configure_byo_key` only ever sends them there.

export const getKeyStatus = defineContract("get_key_status", {
  description: "Whether the learner has a model key of their own here, its last four characters and when it was saved.",
  scope: "tutor:read",
  input: NoInput,
  output: KeyStatus,
  errors: [],
  annotations: { title: "Model key status", readOnly: true, idempotent: true },
  dependencies: [KeyVault],
  http: { method: "GET", path: "/api/keys/anthropic" }
})

export const saveKey = defineContract("save_key", {
  description: "Save the learner's own Anthropic key, in place of any before it. It needs a recent sign-in.",
  scope: "tutor:manage",
  input: Schema.Struct({ key: Schema.RedactedFromValue(Schema.String) }),
  output: KeyStatus,
  errors: [Declared.TextRejected, Declared.StepUpRequired],
  annotations: { title: "Save a model key", readOnly: false, destructive: false, idempotent: true },
  dependencies: [KeyVault, RecentSignIn],
  http: { method: "PUT", path: "/api/keys/anthropic" }
})

export const deleteKey = defineContract("delete_key", {
  description: "Delete the learner's own model key.",
  scope: "tutor:manage",
  input: NoInput,
  output: HttpApiSchema.NoContent,
  errors: [],
  annotations: { title: "Delete the model key", readOnly: false, destructive: true, idempotent: true },
  dependencies: [KeyVault],
  http: { method: "DELETE", path: "/api/keys/anthropic" }
})

// A refused key is never echoed back, nor any part of it.
const notAKey = new TextRejected({
  field: "The key",
  reason: "it isn't an Anthropic API key, which starts with sk-ant-"
})

export const Keys = Layer.mergeAll(
  getKeyStatus.layer(() => KeyVault.use((vault) => vault.keyStatus)),
  saveKey.layer(({ key }) =>
    afterSignIn("key")(isAnthropicKey(key) ? KeyVault.use((vault) => vault.putAnthropicKey(key)) : Effect.fail(notAKey))
  ),
  deleteKey.layer(() => Effect.asVoid(KeyVault.use((vault) => vault.deleteAnthropicKey)))
)
