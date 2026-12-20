import { Schema } from "effect"
import { defineContract, modelText } from "@tutor/capability"
import { EventRecord } from "@tutor/domain"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { DATA_NOTE } from "../views.ts"

export const ExportMyData = Schema.Struct({
  afterSeq: Schema.optional(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 500 })))
})
export type ExportMyData = typeof ExportMyData.Type

export const DataPage = Schema.Struct({
  events: Schema.Array(EventRecord),
  /** Send it as `afterSeq` for the next page; null on the last one. */
  nextAfterSeq: Schema.NullOr(Schema.Int)
})
export type DataPage = typeof DataPage.Type

export const exportMyData = defineContract("export_my_data", {
  description:
    "Everything recorded about this learner, oldest first, a page at a time. Send nextAfterSeq as afterSeq " +
    `for the next page. ${DATA_NOTE}`,
  scope: "tutor:manage",
  input: ExportMyData,
  output: DataPage,
  errors: [],
  annotations: { title: "Export my data", readOnly: true, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "GET", path: "/api/export" },
  mcp: {
    exposed: true,
    toModelOutput: ({ events, nextAfterSeq }) =>
      modelText(
        `Exported ${events.length} events; the client has them.` +
          (nextAfterSeq === null
            ? " That is all of them."
            : ` There are more: call again with afterSeq ${nextAfterSeq}.`)
      )
  }
})

export const MyData = exportMyData.layer((input) => LearnerStore.use((store) => store.exportMyData(input)))
