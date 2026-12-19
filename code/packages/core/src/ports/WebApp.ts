import { Context } from "effect"

/** The learner's own website, for the things only a signed-in page should take. */
export class WebApp extends Context.Service<
  WebApp,
  {
    /** The full address of one of its pages. */
    readonly url: (path: `/${string}`) => string
  }
>()("@tutor/core/ports/WebApp") {}
