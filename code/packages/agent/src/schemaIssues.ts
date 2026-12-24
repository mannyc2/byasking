import { type Schema, SchemaIssue } from "effect"

const issuesOf = SchemaIssue.makeFormatterStandardSchemaV1()

/** What a schema refused, one sentence for each field, for a model to put right. */
export const issuesIn = ({ issue }: Schema.SchemaError): ReadonlyArray<string> =>
  issuesOf(issue).issues.map(({ message, path = [] }) => {
    const field = path.map((step) => String(typeof step === "object" ? step.key : step)).join(".")
    return field === "" ? message : `${field}: ${message}`
  })
