/** The one build-time value this app reads. Vite replaces it, so a production build drops what it guards. */
interface ImportMeta {
  readonly env: { readonly DEV: boolean }
}
