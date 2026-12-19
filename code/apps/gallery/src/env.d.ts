/** Build-time Vite flag for dev-only wiring. */
interface ImportMeta {
  readonly env: { readonly DEV: boolean }
}
