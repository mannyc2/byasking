/** What every screen is made of: a scrolling page with its header, and the ways a load can end. */
import type { Native } from "@effect/ui-native"
import { RefreshControl, SafeArea } from "@effect/ui-native/kit"
import type { CourseView } from "@tutor/core/views"
import { Notice, Pressable, Row, Skeleton, Span, Stack, Text } from "@tutor/design-system/native"
import { color, kitHelper } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import type { LoadFailure, PageHeaderOptions } from "@tutor/ui/logic"
import { ErrorState, PageHeader } from "@tutor/ui/native"
import { failedCall } from "@tutor/client/failures"
import type { Cause } from "effect"
import { IosRoute } from "../routes.ts"
import { inWords } from "@tutor/client/skill"
import { cannotManage } from "@tutor/client/api"

/** What a screen's frame shows above its content, and what it does on a pull. */
export interface ScreenOptions<M> {
  /** `null` for a screen whose content brings its own heading. */
  readonly header: PageHeaderOptions | string | null
  /** One primary button under the heading, when the screen has one. */
  readonly actions?: Native.NoTextInput<M, never> | undefined
  /** A back chevron for a screen opened from another. The swipe from the edge does the same. */
  readonly onBack?: M | undefined
  readonly backLabel?: string | undefined
  /** Pull to refresh: `refreshing` while the reads come back. */
  readonly refresh?: { readonly refreshing: boolean; readonly onRefresh: M } | undefined
}

/**
 * A screen: a scroll under the safe area, the header, then what it shows.
 * The scroll keeps its place while the screen is covered, so Back comes back
 * to where the learner was.
 */
export const Screen =
  <M>(h: Native.H<M>, o: ScreenOptions<M>) =>
  <R = never>(...children: ReadonlyArray<Native.NoTextInput<M, R> | false | null | undefined>) =>
    h.scroll
      .style({ flex: 1, backgroundColor: color.ground })
      .props({ keyboardShouldPersistTaps: "handled", contentInsetAdjustmentBehavior: "automatic" })
      .children(
        o.refresh !== undefined &&
          RefreshControl(h).refreshing(o.refresh.refreshing).on("refresh", o.refresh.onRefresh),
        SafeArea(kitHelper(h)).children(
          Stack(h, { gap: 8 })
            .style({ paddingHorizontal: space[5], paddingTop: space[4], paddingBottom: space[12] })
            .children(
              o.onBack !== undefined &&
                Row(h, { gap: 2 }).children(
                  Pressable(h, {
                    label: o.backLabel ?? "Back",
                    icon: "back",
                    emphasis: "bare",
                    size: "small",
                    onPress: o.onBack
                  })
                ),
              o.header !== null &&
                PageHeader(h, typeof o.header === "string" ? { title: o.header } : o.header, o.actions),
              ...children
            )
        )
      )

/** What a learner who pasted a token does to get the rest. */
export const SIGN_IN_WITH_CODE = "Sign out in Settings, then sign in with a code."

/** How a failed load reads: offline, not there, or failed. */
export const failureOf = (status: number): LoadFailure =>
  status === 0 ? "offline" : status === 403 || status === 404 ? "missing" : "failed"

export interface FailureOptions<M> {
  readonly cause: Cause.Cause<unknown>
  /** What didn't load, mid-sentence: "your courses". */
  readonly what: string
  readonly onRetry?: M
  readonly retrying?: boolean
  /** Where to go when it isn't there. Today, when not given. */
  readonly away?: { readonly label: string; readonly href: string }
}

/**
 * What went wrong, and what to do about it. A 401 never shows here: the HTTP
 * client signs the app out, and the app opens sign-in. What a pasted token
 * can't read says so, since trying again finds the same.
 */
export const Failure = <M>(h: Native.Tags<M>, { away, cause, onRetry, retrying = false, what }: FailureOptions<M>) => {
  const failed = failedCall(cause)
  if (cannotManage(failed)) {
    return Notice(h, { text: `This phone's token can't read ${what}.`, detail: SIGN_IN_WITH_CODE })
  }
  const kind = failureOf(failed.status)
  return ErrorState(h, {
    cause: kind,
    what,
    retrying,
    ...(onRetry === undefined || kind === "missing" ? {} : { onRetry }),
    ...(kind === "missing" ? { link: away ?? { label: "Today's reviews", href: IosRoute.Today.href() } } : {})
  })
}

/** Said to VoiceOver while something loads, with the space it will take held still. */
export const Loading = <M>(h: Native.Tags<M>, what: string, lines = 3) =>
  Stack(h, { gap: 3 })
    .props({ accessible: true, accessibilityLabel: what, accessibilityState: { busy: true } })
    .children(Text(h, { tone: "muted" }).children(what), Skeleton(h, { lines }))

/** A course's skills in prerequisite order, each with how far the learner has got. */
export const SkillList = <M>(h: Native.Tags<M>, skills: CourseView["skills"]) =>
  Stack(h, { gap: 3 })
    .props({ role: "list", accessibilityLabel: "Skills" })
    .children(
      skills.map((skill) =>
        Row(h, { gap: 3, justify: "between" })
          .key(skill.skillId)
          .style({ minHeight: layout.touchTarget })
          .children(
            Stack(h, { gap: 0 }).children(
              Text(h).children(skill.name),
              skill.misconceptions.map((code) =>
                Text(h, { role: "small", tone: "quiet" }).key(code).children(inWords(code))
              )
            ),
            Span(h, { role: "small", tone: "muted", nowrap: true, numeric: true }).children(`Level ${skill.level} of 5`)
          )
      )
    )
