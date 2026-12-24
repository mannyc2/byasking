/** The course's sources over the session, at what the beat on the stage cites. */
import type { OpenTui } from "@effect/ui-opentui"
import type { CourseId } from "@tutor/domain"
import { SourcesPanel } from "../screens/SourcesPanel.ts"
import { Panel } from "@tutor/client/sessionModel"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"

export const SOURCES_KEY = { key: "s", label: "Sources" } as const

const isOpen = ({ panel }: SessionModel) => panel?._tag === "Sources"

/** `s` opens it, and closes it again. */
export const sourcesKey = (model: SessionModel) => ({
  ...SOURCES_KEY,
  onPress: Message.Toggled({ panel: Panel.Sources(), open: !isOpen(model) })
})

export const Sources = (
  h: OpenTui.H<Message>,
  model: SessionModel,
  courseId: CourseId,
  at: { readonly cited: string | null; readonly near: string | null }
) =>
  SourcesPanel(h, {
    key: "sources",
    props: { courseId, open: isOpen(model), ...at, form: "sideSheet" },
    onEmit: { Closed: () => Message.Toggled({ panel: Panel.Sources(), open: false }) }
  })
