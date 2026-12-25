// @effect-diagnostics unstableApiUsage:off -- Effect's child processes are still marked unstable
import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { Config, Effect, Redacted, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

/** Hands a value to the repo's Actions secrets through stdin, with your own `gh` login. It runs again when it changes. */
const RepoSecret = Alchemy.Action(
  "RepoSecret",
  Effect.fn(function* ({ name, value }: { readonly name: string; readonly value: Redacted.Redacted<string> }) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const stdin = Stream.make(new TextEncoder().encode(Redacted.value(value)))
    const exitCode = yield* spawner.exitCode(ChildProcess.make("gh", ["secret", "set", name], { stdin }))
    if (exitCode !== 0) return yield* Effect.die(new Error(`gh couldn't set ${name}: exit ${exitCode}`))
    return { name }
  })
)

/**
 * The Cloudflare token the Deploy workflow signs in with, as a stack of its own: a deploy can't change what it may do.
 * It is run by hand, signed in to Cloudflare and to `gh`, and puts the token and the account's id in the repo's secrets.
 *
 * It holds what `alchemy.run.ts` creates and no more. Workers, databases, buckets and queues can only be granted for the
 * whole account; everything about a zone is granted for TUTOR_DOMAIN alone.
 */
export default Alchemy.Stack(
  "SocraticTutorDeploy",
  { providers: Cloudflare.providers(), state: Cloudflare.state({ workerName: "socratic-tutor-state" }) },
  Effect.gen(function* () {
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment
    const account = `com.cloudflare.api.account.${accountId}`
    const zone = Cloudflare.Zone.Zone.lookup({ name: yield* Config.String("TUTOR_DOMAIN") })
    const token = yield* Cloudflare.ApiToken.AccountApiToken("DeployToken", {
      name: "socratic-tutor deploy (GitHub Actions)",
      policies: [
        {
          effect: "allow",
          permissionGroups: [
            "Account Settings Read",
            "Account Analytics Read",
            "Workers Scripts Write",
            "Workers Observability Write",
            "D1 Write",
            "Workers R2 Storage Write",
            "Queues Write",
            "Turnstile Sites Write",
            "Email Sending Write",
            "Notifications Write",
            // Alchemy's state store keeps its key here, and reading it takes a Worker bound to it, which reading alone can't make.
            "Secrets Store Write"
          ],
          resources: { [account]: "*" }
        },
        {
          effect: "allow",
          permissionGroups: ["Zone Read", "DNS Write", "Workers Routes Write", "SSL and Certificates Write"],
          resources: Output.map(zone.zoneId, (id) => ({
            [account]: { [`com.cloudflare.api.account.zone.${id}`]: "*" }
          }))
        }
      ]
    })
    yield* RepoSecret("Token", { name: "CLOUDFLARE_API_TOKEN", value: token.value })
    yield* RepoSecret("Account", { name: "CLOUDFLARE_ACCOUNT_ID", value: Redacted.make(accountId) })
    return { name: token.name, status: token.status }
  })
)
