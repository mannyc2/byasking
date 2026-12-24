/** Bun has no workerd runtime module, so the OAuth library gets the same stand-in for it that the tests use. */
import { plugin } from "bun"
import * as workers from "../../../api/test/cloudflareWorkersStub.ts"

void plugin({
  name: "cloudflare:workers",
  setup: (build) => build.module("cloudflare:workers", () => ({ exports: { ...workers }, loader: "object" }))
})
