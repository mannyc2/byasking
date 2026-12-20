/** Socratic Tutor in the terminal. `byasking` in `cli.ts` runs it, and these are the parts to run it in another way. */
export { App } from "./App.ts"
export { byasking, CommandFailed, Launcher, runArgs, VERSION } from "./commands.ts"
export { APP_NAME, DEFAULT_SERVER, KeptFiles, Server } from "./config.ts"
export { ApiLive, appLayer } from "./layers.ts"
export { TuiRoute } from "./routes.ts"
