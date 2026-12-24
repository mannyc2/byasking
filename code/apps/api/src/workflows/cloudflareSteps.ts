import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"
import { WorkflowSteps } from "./steps.ts"

/**
 * The steps over Cloudflare Workflows, inside a running instance: each is a `step.do`, kept by Cloudflare once it
 * succeeds and retried by it as its options say.
 */
export const cloudflareSteps: Effect.Effect<WorkflowSteps["Service"], never, Cloudflare.WorkflowStep> = Effect.map(
  Effect.context<Cloudflare.WorkflowStep>(),
  (context) =>
    WorkflowSteps.of({
      run: (name, effect, options) =>
        Cloudflare.Workflows.task(name, effect, options === undefined ? undefined : { ...options }).pipe(
          Effect.provideContext(context)
        )
    })
)

/** Runs a workflow on the instance's own steps. */
export const onCloudflareSteps = <A, E, R>(workflow: Effect.Effect<A, E, R>) =>
  Effect.provideServiceEffect(workflow, WorkflowSteps, cloudflareSteps)
