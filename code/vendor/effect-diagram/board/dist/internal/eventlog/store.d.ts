import * as EventLog from "effect/eventlog/EventLog";
import * as Layer from "effect/Layer";
import { Persistence } from "../board/persistence.js";
/** A board's store over the event log in context. */
export declare const layer: Layer.Layer<Persistence, never, EventLog.EventLog>;
