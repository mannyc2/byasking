/** Who is connected and who pays, as the lesson page reads them before a lesson. */
import { GetAgents, GetPlan } from "@tutor/client/reads"
import type { AgentList } from "@tutor/core/capabilities/agents"
import { type Payer, PlanSummary } from "@tutor/core/capabilities/billing"
import type { Agent } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { HtmlScene } from "effect/ui/html/testing"
import { SessionPageNoDeps } from "../../src/pages/Session.ts"
import { address } from "./api.ts"

export const agentsAre = (...agents: ReadonlyArray<Agent>): AgentList => ({ agents, address })

export const planWith = (pays: Payer | null, over: Partial<typeof PlanSummary.Encoded> = {}): PlanSummary =>
  Schema.decodeSync(Schema.toCodecJson(PlanSummary))({
    plan: "free",
    status: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    manageable: false,
    pays,
    period: { monthKey: "2026-12", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" },
    spend: {
      monthKey: "2026-12",
      usedMicroCents: 0,
      capMicroCents: 0,
      percentUsed: 0,
      warningAt80: false,
      exhausted: false,
      byoActive: pays === "byo"
    },
    ...over
  })

/** The lesson page for someone with Claude Code connected and a plan that pays. */
export const sessionScene = (props: Parameters<typeof HtmlScene.make<typeof SessionPageNoDeps>>[1]) =>
  Effect.map(HtmlScene.make(SessionPageNoDeps, props), (s) =>
    s.loaded("agents", agentsAre("claude_code")).loaded("plan", planWith("platform"))
  )

/** The same someone, for a page that reads it. */
export const Standing = Layer.merge(
  GetAgents.toLayer(() => Effect.succeed(agentsAre("claude_code"))),
  GetPlan.toLayer(() => Effect.succeed(planWith("platform")))
)
