/** `/session/<courseId>` is the session screen; anything else is home. */
export const sessionCourse = (pathname: string): string | null =>
  /^\/session\/([a-z0-9][a-z0-9-]{0,63})\/?$/.exec(pathname)?.[1] ?? null
