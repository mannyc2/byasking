/** Nothing followed yet. */
export const make = () => ({ mouse: undefined, down: new Set() });
/** Follows a pointer's input: whether it is the mouse's. */
export const track = (pointers, input) => {
    const [pointer, at] = [input.pointer, input.sample.at];
    const free = !pointers.down.has(pointer);
    if (input._tag === "Down")
        pointers.down.add(pointer);
    else if (input._tag !== "Move")
        pointers.down.delete(pointer);
    if (pointers.mouse?.pointer !== pointer && !(input._tag === "Move" && free))
        return false;
    pointers.mouse = input._tag === "Cancel" ? undefined : { pointer, at };
    return true;
};
/** A wheel at a point, in view px: the mouse's point, its pointer kept. */
export const wheel = (pointers, at) => {
    pointers.mouse = { pointer: pointers.mouse?.pointer, at };
};
