/**
 * What the binding hands the engine runtime to install one module: each export with the checks
 * its members run, as JSON. The binding builds it from a module shape, with every type
 * reduced to what a check needs and every member given the id the host dispatches on.
 */
import type { Privilege } from './format';

/** A value check, from a member's metadata type. */
export type RuntimeType =
    | { readonly kind: 'any' | 'boolean' | 'string' | 'number' | 'undefined' }
    /** A closure; `signature` is how BDS's errors write its type, such as `() => void`. */
    | { readonly kind: 'function'; readonly signature: string }
    | { readonly kind: 'instance' | 'enum'; readonly module: string; readonly name: string }
    /** An interface or a map: any object. */
    | { readonly kind: 'object'; readonly name: string }
    | { readonly kind: 'array'; readonly element: RuntimeType }
    | { readonly kind: 'optional'; readonly type: RuntimeType }
    | { readonly kind: 'variant'; readonly types: readonly RuntimeType[] }
    /** An argument the host converts and checks itself, which the runtime passes on as it is. */
    | { readonly kind: 'host' };

/**
 * How BDS's conversion errors name one argument, from the metadata: the argument's place, and its
 * type as the errors write it. Protocol 2259's pinned server names the argument and the function,
 * as the parity suite's `argument-errors` scenario recorded.
 */
export interface ArgumentLabel {
    /** The argument's name in the metadata, or the property's for a setter's value. */
    readonly name: string;
    /**
     * `Function argument [0] ('callback') in function 'System::run'`, or `Variable assignment
     * ('scale') for 'DebugShape::scale'` for a setter's value.
     */
    readonly target: string;
    /** The type, such as `Closure: () => void` or `number | undefined`. */
    readonly expected: string;
}

/** One argument's checks. */
export interface RuntimeArgument extends ArgumentLabel {
    readonly type: RuntimeType;
    /** Whether the argument may be left out or `undefined`. */
    readonly optional: boolean;
    /** The value an omitted argument takes. */
    readonly default?: string | number | boolean;
    readonly min?: number;
    readonly max?: number;
    readonly maxLength?: number;
    /**
     * Set on a float property's value. BDS words a float property's bounds error without the value
     * and with the float range for a side the metadata leaves open, as the `debug-shapes` scenario
     * recorded for `DebugShape.maximumRenderDistance = -1`.
     */
    readonly float?: true;
}

/** A call into the host: its member id and the checks its arguments pass first. */
export interface RuntimeCall {
    readonly id: number;
    readonly arguments: readonly RuntimeArgument[];
    /** How many arguments a call must pass. */
    readonly required: number;
    /**
     * Set when the member returns plain data, an interface or an array of plain values, which the
     * host passes as one JSON string and the runtime parses.
     */
    readonly json?: true;
    /**
     * Set when the served version's metadata says the member returns nothing, so the runtime drops
     * what its implementation returns for a later version, such as `Player.playMusic`'s
     * `SoundInstance`.
     */
    readonly void?: true;
}

/** A member of a class. */
export type RuntimeMember =
    | { readonly kind: 'method'; readonly name: string; readonly static: boolean; readonly call: RuntimeCall }
    | {
          readonly kind: 'property';
          readonly name: string;
          readonly static: boolean;
          readonly get: number;
          /** Set when the getter returns plain data as JSON, as {@link RuntimeCall.json} is. */
          readonly json?: true;
          /** Absent for a read-only property. Its one argument is the value. */
          readonly set?: RuntimeCall;
      }
    | {
          readonly kind: 'constant';
          readonly name: string;
          readonly static: boolean;
          readonly value: string | number | boolean;
      };

/** One name a module exports. */
export type RuntimeExport =
    | {
          readonly kind: 'class';
          readonly name: string;
          readonly base?: { readonly module: string; readonly name: string };
          /** Absent when scripts cannot construct the class. */
          readonly construct?: RuntimeCall;
          readonly iterable: boolean;
          readonly members: readonly RuntimeMember[];
      }
    | {
          readonly kind: 'error';
          readonly name: string;
          readonly construct?: RuntimeCall;
          readonly properties: readonly string[];
      }
    | { readonly kind: 'enum'; readonly name: string; readonly values: readonly [string, string | number | boolean][] }
    | { readonly kind: 'constant'; readonly name: string; readonly value: string | number | boolean }
    | { readonly kind: 'object'; readonly name: string; readonly module: string; readonly className: string }
    | { readonly kind: 'function'; readonly name: string; readonly call: RuntimeCall };

/** Everything one module installs, with each class after the class it extends. */
export interface RuntimePlan {
    readonly module: string;
    readonly exports: readonly RuntimeExport[];
}

/** What the host dispatches a member id to. */
export interface MemberEntry {
    readonly module: string;
    /** The class or error; empty for a module function. */
    readonly owner: string;
    readonly member: string;
    readonly access: 'call' | 'construct' | 'get' | 'set';
    /** The privileges besides `default` that the member may run under, from its metadata. */
    readonly privilege: readonly Privilege[];
    /** How BDS's conversion errors name each argument, or a setter's value. */
    readonly arguments: readonly ArgumentLabel[];
}
