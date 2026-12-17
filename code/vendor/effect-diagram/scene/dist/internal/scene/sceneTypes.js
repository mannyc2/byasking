/**
 * A scene's brand: an own string key every scene carries, so a spread (`{ ...scene }`) keeps it, unlike a brand on a
 * prototype. Its Schema fills it in when decoding and leaves it out when encoding.
 */
export const TypeId = "~effect-diagram/scene/Scene";
