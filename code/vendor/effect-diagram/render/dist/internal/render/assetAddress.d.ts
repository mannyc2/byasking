import * as Option from "effect/Option";
/** An IP address read from its text: IPv4 as its 32-bit value, IPv6 as its eight 16-bit groups. */
export type Ip = {
    readonly _tag: "V4";
    readonly value: number;
} | {
    readonly _tag: "V6";
    readonly groups: ReadonlyArray<number>;
};
/** An address written as an IP, in any form a socket reads; none for a name. */
export declare const readIp: (text: string) => Option.Option<Ip>;
/** Whether an address is on the public internet, the IPv4 address an IPv6 one carries checked as itself. */
export declare const isPublicIp: (ip: Ip) => boolean;
/** An address's one canonical form: IPv4 in dotted decimal, IPv6 as its eight groups in lower-case hex. */
export declare const canonicalIp: (ip: Ip) => string;
/**
 * Whether an address written as an IP may be fetched: not loopback, link-local, private, unique-local, shared,
 * multicast or reserved, nor an IPv6 address carrying such an IPv4 address, in any form a socket reads (octal, hex
 * and short IPv4 among them). A name is not an address: none.
 */
export declare const isPublicAddress: (address: string) => Option.Option<boolean>;
/** A name that always means this machine. */
export declare const isLocalName: (host: string) => boolean;
