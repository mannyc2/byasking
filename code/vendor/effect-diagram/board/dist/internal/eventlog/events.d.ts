import * as Look from "@effect-diagram/scene/Look";
import type * as Event from "effect/eventlog/Event";
import * as EventGroup from "effect/eventlog/EventGroup";
import type * as EventJournal from "effect/eventlog/EventJournal";
import * as EventLog from "effect/eventlog/EventLog";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";
import type { Author } from "../board/boardTypes.js";
import * as Hlc from "../board/hlc.js";
/**
 * A time on a replica's hybrid logical clock (`Board.Hlc`), as an event carries it: a wall time no earlier than the
 * epoch, and a counter that is a safe integer (`Schema.Int`, below 2^53). How far ahead of a replica's own wall clock
 * a time may be and still move its clock is the sync's bound (`sync.ts`'s `MAX_SKEW_MS`).
 */
export declare const HlcSchema: Schema.Codec<Hlc.Hlc>;
/** An event's author (`by`) as the board's: the user where it names none the board knows. */
export declare const authorOf: (by: string | undefined) => Author;
/** The board's events in an event log, each keyed by its document. */
export declare const DiagramEvents: EventGroup.EventGroup<Event.Event<"ModelPatched", Schema.Struct<{
    readonly documentId: Schema.String;
    readonly hlc: Schema.Codec<Hlc.Hlc, Hlc.Hlc, never, never>;
    readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>;
    readonly by: Schema.optional<Schema.String>;
}>, Schema.Void, Schema.Never> | Event.Event<"LookPatched", Schema.Struct<{
    readonly documentId: Schema.String;
    readonly hlc: Schema.Codec<Hlc.Hlc, Hlc.Hlc, never, never>;
    readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>;
    readonly by: Schema.optional<Schema.String>;
}>, Schema.Void, Schema.Never> | Event.Event<"SnapshotCompacted", Schema.Struct<{
    readonly documentId: Schema.String;
    readonly hlc: Schema.Codec<Hlc.Hlc, Hlc.Hlc, never, never>;
    readonly snapshot: Schema.Unknown;
}>, Schema.Void, Schema.Never>>;
/** The schema a log writes the events with (`EventLog.write`). */
export declare const schema: EventLog.EventLogSchema<EventGroup.EventGroup<Event.Event<"ModelPatched", Schema.Struct<{
    readonly documentId: Schema.String;
    readonly hlc: Schema.Codec<Hlc.Hlc, Hlc.Hlc, never, never>;
    readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>;
    readonly by: Schema.optional<Schema.String>;
}>, Schema.Void, Schema.Never> | Event.Event<"LookPatched", Schema.Struct<{
    readonly documentId: Schema.String;
    readonly hlc: Schema.Codec<Hlc.Hlc, Hlc.Hlc, never, never>;
    readonly patch: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly op: Schema.Literal<"add">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"remove">;
        readonly path: Schema.String;
        readonly description: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly op: Schema.Literal<"replace">;
        readonly path: Schema.String;
        readonly value: Schema.Codec<Schema.Json, Schema.Json, never, never>;
        readonly description: Schema.optionalKey<Schema.String>;
    }>]>>;
    readonly by: Schema.optional<Schema.String>;
}>, Schema.Void, Schema.Never> | Event.Event<"SnapshotCompacted", Schema.Struct<{
    readonly documentId: Schema.String;
    readonly hlc: Schema.Codec<Hlc.Hlc, Hlc.Hlc, never, never>;
    readonly snapshot: Schema.Unknown;
}>, Schema.Void, Schema.Never>>>;
/** One of the board's events, its tag and its payload (`EventLog.groupCompaction`'s `events`). */
export type DiagramEvent = Event.TaggedPayload<EventGroup.Events<typeof DiagramEvents>>;
/** Events in time order: by wall time, then counter, then replica (`Hlc.Order`). */
export declare const byTime: Order.Order<DiagramEvent>;
/** An event's key by its kind and time: one event of a kind at a time, as replica ids are unique on a log. */
export declare const keyAt: (tag: DiagramEvent["_tag"], { logical, replicaId, wallMs }: Hlc.Hlc) => string;
/** An event's key (`keyAt`). */
export declare const keyOf: (event: DiagramEvent) => string;
/** A handler's payload as the event it is: none for a tag or a payload that is not the board's. */
export declare const eventOf: (tag: string, payload: unknown) => Option.Option<DiagramEvent>;
/** A journal's entry as the event it is: none for another group's, or a payload that does not decode. */
export declare const decodeEntry: (entry: EventJournal.Entry) => Option.Option<DiagramEvent>;
/** A document's events among a journal's entries, as the log holds them. */
export declare const eventsIn: (entries: ReadonlyArray<EventJournal.Entry>, documentId: string) => ReadonlyArray<DiagramEvent>;
/** What a snapshot holds (`SnapshotCompacted`'s `snapshot`): the document's model, encoded, and its look. */
export declare const SnapshotBody: Schema.Struct<{
    readonly model: Schema.Unknown;
    readonly look: Schema.Codec<Look.Look, unknown, never, never>;
}>;
