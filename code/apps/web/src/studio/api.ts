/**
 * The studio's calls to the API Worker, over the typed client. A call that fails says only its status, which the panels
 * turn into words.
 */
import type { CourseId } from "@tutor/domain"
import type { DescribeText, MapProposal, ProposeMapChanges, TextDescription } from "@tutor/core/capabilities/authoring"
import type { SharedCourse, Visibility } from "@tutor/core/capabilities/catalogue"
import type { CourseDetails, SourceList } from "@tutor/core/capabilities/coursePages"
import type { EditSkillMap, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ApiClient, type ApiFailed, asApiFailed } from "@tutor/core/client"
import type { ReferenceScheme, SourceAdded } from "@tutor/core/ports/CorpusSearch"
import { Context, Effect, Layer } from "effect"

/** A text as `add_source` takes it, without the course, which the address names. */
export interface NewSource {
  readonly title: string
  readonly licence: string
  readonly edition: string
  readonly translator: string
  readonly referenceScheme: ReferenceScheme
  readonly text: string
}

export interface PublishTerms {
  readonly visibility: Visibility
  readonly rightsConfirmed: boolean
  readonly summary: string
}

type Call<A> = Effect.Effect<A, ApiFailed>

/** Everything the studio reads and writes, on the page's own origin. */
export class StudioApi extends Context.Service<
  StudioApi,
  {
    readonly editSkillMap: (input: EditSkillMap) => Call<SkillMapView>
    readonly listSources: (courseId: CourseId) => Call<SourceList>
    readonly addSource: (courseId: CourseId, source: NewSource) => Call<SourceAdded>
    readonly publish: (courseId: CourseId, terms: PublishTerms) => Call<SharedCourse>
    readonly details: (courseId: CourseId) => Call<CourseDetails>
    /** Asks the model how to change the map. Nothing is saved. */
    readonly proposeMap: (input: ProposeMapChanges) => Call<MapProposal>
    /** Asks the model what a text says about itself. Nothing is saved. */
    readonly describeText: (input: DescribeText) => Call<TextDescription>
  }
>()("@tutor/web/studio/api/StudioApi") {
  static readonly layer = Layer.effect(
    StudioApi,
    Effect.map(ApiClient, (client) =>
      StudioApi.of({
        editSkillMap: ({ courseId, ...payload }) =>
          asApiFailed(client.write.edit_skill_map({ params: { courseId }, payload })),
        listSources: (courseId) => asApiFailed(client.open.list_sources({ params: { courseId } })),
        addSource: (courseId, { edition, translator, ...source }) =>
          asApiFailed(
            client.write.add_source({ params: { courseId }, payload: { ...source, ...given({ edition, translator }) } })
          ),
        publish: (courseId, { summary, ...terms }) =>
          asApiFailed(
            client.manage.publish_course({ params: { courseId }, payload: { ...terms, ...given({ summary }) } })
          ),
        details: (courseId) => asApiFailed(client.open.get_shared_course({ params: { courseId } })),
        proposeMap: ({ courseId, ...payload }) =>
          asApiFailed(client.write.propose_map_changes({ params: { courseId }, payload })),
        describeText: ({ courseId, ...payload }) =>
          asApiFailed(client.write.describe_text({ params: { courseId }, payload }))
      })
    )
  ).pipe(Layer.provide(ApiClient.layer))
}

/** The optional fields that were filled in. An empty one is left out, so the server keeps none. */
const given = <Fields extends Readonly<Record<string, string>>>(fields: Fields): Partial<Fields> => {
  const filled: Partial<Record<string, string>> = {}
  for (const [key, value] of Object.entries(fields)) if (value.trim() !== "") filled[key] = value.trim()
  return filled as Partial<Fields>
}

/** The address a shared course opens at, which the Courses page reads to offer it. */
export const sharePath = (courseId: CourseId): string => `/courses?start=${encodeURIComponent(courseId)}`
