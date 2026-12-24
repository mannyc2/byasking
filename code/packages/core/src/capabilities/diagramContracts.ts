import type { DiagramProblem } from "@tutor/diagram/types"
import { DiagramCheckReport } from "@tutor/diagram/types"
import { defineContract, modelText } from "@tutor/capability"
import { Declared, writeRefusals } from "../declared.ts"
import { DiagramStore } from "../ports/DiagramStore.ts"
import { DATA_NOTE } from "../views.ts"
import {
  BoardActionView,
  CheckDiagram,
  DiagramDeclared,
  DiagramGuide,
  DiagramPatchedView,
  DiagramShownView,
  DiagramsView,
  DiagramView,
  GetDiagram,
  GuideDiagram,
  ListDiagrams,
  PatchDiagram,
  RecordBoardAction,
  ShowDiagram
} from "./diagramViews.ts"

// The diagram tools: pick a type, check a diagram with its fixes, show it, patch it, and record what the learner did
// on the board.

const warningsLine = (warnings: ReadonlyArray<DiagramProblem>) =>
  warnings.length === 0 ? "" : ` Warnings: ${warnings.map(({ at, message }) => `${at || "/"} ${message}`).join("; ")}.`

export const guideDiagram = defineContract("guide_diagram", {
  description:
    "Which diagram fits, and how to write it. Give need (what the picture should show, in a few words) to rank the " +
    "33 types; give type for its JSON Schema, an example as Model JSON and as Mermaid, and the problem codes a " +
    "check reports. If no type fits, explain in words: a wrong picture teaches worse than none.",
  scope: "tutor:read",
  input: GuideDiagram,
  output: DiagramGuide,
  errors: [],
  annotations: { title: "Guide to diagrams", readOnly: true, destructive: false, idempotent: true },
  dependencies: [],
  http: { method: "GET", path: "/api/diagrams/guide" },
  mcp: { exposed: true }
})

export const checkDiagram = defineContract("check_diagram", {
  description:
    "Check a diagram without showing it. source is Model ({type, model} JSON), Mermaid ({text}) or Simple (the " +
    "tutor's node map). Mistakes come back as problems, never as a failed call: each names where (`at`) and often " +
    "a `fix` (a JSON Patch to apply). ok means show_diagram will take it; outline is what a screen reader hears.",
  scope: "tutor:read",
  input: CheckDiagram,
  output: DiagramCheckReport,
  errors: [],
  annotations: { title: "Check a diagram", readOnly: true, destructive: false, idempotent: true },
  dependencies: [],
  http: { method: "POST", path: "/api/diagrams/check" },
  mcp: { exposed: true }
})

export const showDiagram = defineContract("show_diagram", {
  description:
    "Show the learner a diagram for a skill in the open session. It is checked first: one with errors is refused " +
    "with the fix for each, as check_diagram reports them. Returns the diagramId and revision 1, which " +
    "patch_diagram and record_board_action take.",
  scope: "tutor:write",
  input: ShowDiagram,
  output: DiagramShownView,
  errors: [
    DiagramDeclared.DiagramRejected,
    Declared.UnknownCourse,
    Declared.UnknownSkill,
    Declared.SessionClosed,
    ...writeRefusals
  ],
  annotations: { title: "Show a diagram", readOnly: false, destructive: false, idempotent: true },
  dependencies: [DiagramStore],
  http: { method: "POST", path: "/api/courses/:courseId/diagrams" },
  mcp: {
    exposed: true,
    toModelOutput: ({ diagramId, outline, revision, title, type, warnings }) =>
      modelText(
        `Showed ${type} "${title}" as ${diagramId} at revision ${revision}: ${outline[0]?.text ?? title}` +
          warningsLine(warnings)
      )
  }
})

export const patchDiagram = defineContract("patch_diagram", {
  description:
    "Change a shown diagram with a JSON Patch made against expectedRevision. Paths may name parts by id " +
    "(/nodes/b/label). The result is checked again, and refused if it has errors. Returns the next revision and " +
    "undo, the patch that steps back. If the diagram moved on, get_diagram and make the patch again.",
  scope: "tutor:write",
  input: PatchDiagram,
  output: DiagramPatchedView,
  errors: [
    DiagramDeclared.DiagramRejected,
    DiagramDeclared.UnknownDiagram,
    DiagramDeclared.StaleDiagramRevision,
    Declared.SessionClosed,
    ...writeRefusals
  ],
  annotations: { title: "Patch a diagram", readOnly: false, destructive: false, idempotent: true },
  dependencies: [DiagramStore],
  http: { method: "PATCH", path: "/api/diagrams/:diagramId" },
  mcp: {
    exposed: true,
    toModelOutput: ({ diagramId, revision, undo, warnings }) =>
      modelText(
        `Patched ${diagramId} to revision ${revision}; undo has ${undo.length} operation(s).` + warningsLine(warnings)
      )
  }
})

export const recordBoardAction = defineContract("record_board_action", {
  description:
    "Record what the learner did on a diagram: the parts they pressed, dragged or picked, on the revision they " +
    "saw. Returns its eventId, which record_check takes as answerRef.",
  scope: "tutor:write",
  input: RecordBoardAction,
  output: BoardActionView,
  errors: [
    DiagramDeclared.UnknownDiagram,
    DiagramDeclared.InvalidBoardAction,
    Declared.SessionClosed,
    ...writeRefusals
  ],
  annotations: { title: "Record a board action", readOnly: false, destructive: false, idempotent: true },
  dependencies: [DiagramStore],
  http: { method: "POST", path: "/api/diagrams/:diagramId/actions" },
  mcp: {
    exposed: true,
    toModelOutput: ({ eventId, picked }) =>
      modelText(`Recorded the learner's pick of ${picked.join(", ")}. answerRef: ${eventId}.`)
  }
})

export const getDiagram = defineContract("get_diagram", {
  description:
    "Read a diagram's latest revision: its body (type, model, outline) and, with format svg, its drawing. " +
    `Patch against the revision it returns. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: GetDiagram,
  output: DiagramView,
  errors: [DiagramDeclared.UnknownDiagram],
  annotations: { title: "Read a diagram", readOnly: true, destructive: false, idempotent: true },
  dependencies: [DiagramStore],
  http: { method: "GET", path: "/api/diagrams/:diagramId" },
  mcp: { exposed: true }
})

export const listDiagrams = defineContract("list_diagrams", {
  description: `List a course's diagrams, newest first, or one skill's. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: ListDiagrams,
  output: DiagramsView,
  errors: [],
  annotations: { title: "List diagrams", readOnly: true, destructive: false, idempotent: true },
  dependencies: [DiagramStore],
  http: { method: "GET", path: "/api/courses/:courseId/diagrams" },
  mcp: { exposed: true }
})

/** Every diagram tool, for the MCP toolkit. */
export const diagramToolContracts = [
  guideDiagram,
  checkDiagram,
  showDiagram,
  patchDiagram,
  recordBoardAction,
  getDiagram,
  listDiagrams
] as const

/** The diagram tools by the API group each joins. */
export const diagramHttpContracts = {
  read: [guideDiagram, checkDiagram, getDiagram, listDiagrams],
  write: [showDiagram, patchDiagram, recordBoardAction]
} as const
