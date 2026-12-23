/**
 * The one home of the per-entity state a component keeps between ticks.
 *
 * A component's timers, cooldowns and counters decide what the entity does next, so they are
 * authoritative state like an attribute or a property. They live on the {@link EntityInstance} in
 * a {@link ComponentStates} slot keyed by component name, where a host can read, write, save and
 * restore them, and where the owner hears of every change with its previous and new value.
 *
 * Values are plain data: numbers, strings, booleans, `null`, arrays and plain objects. Another
 * entity is named by its id. That is the subset of a world's plain data that a JSON record keeps
 * unchanged, which is how the server saves an entity.
 */

import { isRecord } from './components/schemas';
import { EntitiesErrors } from '@jsprismarine/errors/entities';

/** A value a component state may hold anywhere below its top level. */
export type ComponentStateData =
    null | boolean | number | string | readonly ComponentStateData[] | ComponentStateRecord;

/**
 * One component's state: a plain object whose fields are {@link ComponentStateData}.
 *
 * The top level is always an object, never `null`, so `null` can stand for "no state" wherever a
 * write is described by its before and after values.
 */
export type ComponentStateRecord = { readonly [field: string]: ComponentStateData };

/** Checks that an unknown value is one field of a component's state, narrowing it to `T`. */
export type ComponentStateGuard<T extends ComponentStateData> = (value: unknown) => value is T;

/** The type a {@link ComponentStateGuard} narrows to. */
export type Guarded<G> = G extends ComponentStateGuard<infer T> ? T : never;

/** The state shape that a map of field guards describes. */
export type ComponentStateShape<F extends Readonly<Record<string, ComponentStateGuard<ComponentStateData>>>> = {
    readonly [K in keyof F]: Guarded<F[K]>;
};

/**
 * A component's declaration of its state: which component it belongs to and what shape it has.
 *
 * The declaration is the typed accessor. {@link ComponentStates.get} and
 * {@link ComponentStates.set} take it and return or accept `S`, and the guard checks every value
 * that arrives untyped, from a save or from a host's undo, before a component can read it.
 */
export interface ComponentStateKey<S extends ComponentStateRecord> {
    /** The component name the state is filed under, such as `minecraft:breathable`. */
    readonly component: string;
    /**
     * Whether a value has this state's shape.
     *
     * @param accepted - A frozen state this guard accepted before. A field the value shares with
     *   it is not checked again.
     */
    readonly is: (value: unknown, accepted?: ComponentStateRecord | null) => value is S;
    /**
     * False for state that means something only in the session that wrote it, such as another
     * entity's runtime id, which the next session draws again. The saved form leaves it out, so
     * a reload starts the component from its `onInitialize` state. Absent means saved.
     */
    readonly saved?: false;
}

/** Options for {@link defineComponentState}. */
export interface ComponentStateOptions {
    /**
     * False to keep the state out of the saved form, for state that names something by a
     * session's runtime id. See {@link ComponentStateKey.saved}.
     */
    readonly saved?: boolean;
}

/**
 * A finite number. A JSON record writes `Infinity` and `NaN` as `null`, which a guard then refuses
 * on restore, so the state would load as the component's initial state.
 */
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Field guards for {@link defineComponentState}. */
export const stateField = {
    /** A finite number; see {@link isFiniteNumber}. */
    number: isFiniteNumber,
    /** A boolean. */
    boolean: (value: unknown): value is boolean => typeof value === 'boolean',
    /** An entity id, as the filter views report one: a string, or a finite number. */
    id: (value: unknown): value is string | number => typeof value === 'string' || isFiniteNumber(value),
    /** A field that may also be `null`. */
    nullable:
        <T extends ComponentStateData>(guard: ComponentStateGuard<T>): ComponentStateGuard<T | null> =>
        (value): value is T | null =>
            value === null || guard(value),
    /** A list whose every entry passes the guard. */
    list:
        <T extends ComponentStateData>(guard: ComponentStateGuard<T>): ComponentStateGuard<readonly T[]> =>
        (value): value is readonly T[] =>
            Array.isArray(value) && value.every(guard)
} as const;

/**
 * Declares one component's state, once, by its field guards.
 *
 * A component holds no state of its own; it reads and writes through the key this returns.
 *
 * @param component - The component name, which is also the slot key.
 * @param fields - One guard per field. The state type is derived from them.
 * @param options - Whether the state is saved; it is unless `saved` is false.
 * @example
 * ```typescript
 * const AIR = defineComponentState('minecraft:breathable', {
 *     remaining: stateField.number,
 *     untilHurt: stateField.number
 * });
 * entity.componentState.set(AIR, { remaining: 300, untilHurt: 10 });
 * ```
 */
export const defineComponentState = <const F extends Readonly<Record<string, ComponentStateGuard<ComponentStateData>>>>(
    component: string,
    fields: F,
    options: ComponentStateOptions = {}
): ComponentStateKey<ComponentStateShape<F>> => {
    const guards = Object.entries(fields);
    return {
        component,
        is: (value, accepted): value is ComponentStateShape<F> => {
            if (!isRecord(value)) return false;
            for (const [name, guard] of guards) {
                const field = value[name];
                if (accepted !== undefined && accepted !== null && field === accepted[name]) continue;
                if (!guard(field)) return false;
            }
            return true;
        },
        ...(options.saved === false ? { saved: false } : {})
    };
};

/** Whether an unknown value, such as one parsed from a save, is plain component state data. */
const isStateData = (value: unknown): value is ComponentStateData => {
    if (value === null) return true;
    switch (typeof value) {
        case 'boolean':
        case 'string':
            return true;
        case 'number':
            return isFiniteNumber(value);
        case 'object':
            return Array.isArray(value) ? value.every(isStateData) : isComponentStateRecord(value);
        default:
            return false;
    }
};

/** Whether an unknown value is a plain object of {@link ComponentStateData}. */
export const isComponentStateRecord = (value: unknown): value is ComponentStateRecord =>
    isRecord(value) && Object.getPrototypeOf(value) === Object.prototype && Object.values(value).every(isStateData);

/** Narrows a state value to a list; `Array.isArray` leaves a readonly list in its false branch. */
const isList = (value: ComponentStateData): value is readonly ComponentStateData[] => Array.isArray(value);

/** Whether two state values hold the same data, field by field. */
const sameData = (left: ComponentStateData, right: ComponentStateData): boolean => {
    if (left === right) return true;
    if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
    if (isList(left) || isList(right)) {
        if (!isList(left) || !isList(right) || left.length !== right.length) return false;
        for (let index = 0; index < left.length; index += 1) {
            const mine = left[index];
            const other = right[index];
            if (mine === undefined || other === undefined || !sameData(mine, other)) return false;
        }
        return true;
    }
    const fields = Object.keys(left);
    if (fields.length !== Object.keys(right).length) return false;
    for (const field of fields) {
        const mine = left[field];
        const other = right[field];
        if (mine === undefined || other === undefined || !sameData(mine, other)) return false;
    }
    return true;
};

/**
 * Freezes a state value all the way down, so a before-value handed to a host cannot change later.
 *
 * @param held - What the slot held in this value's place, which is frozen all the way down
 *   already: a part the new value took over from it is left alone.
 */
const deepFreeze = (value: ComponentStateData, held: ComponentStateData | undefined): void => {
    if (value === held || value === null || typeof value !== 'object') return;
    // Into a frozen value too: `Object.freeze({ seen: [] })` leaves `seen` open to a push.
    if (isList(value)) for (const entry of value) deepFreeze(entry, undefined);
    else {
        const parts =
            held !== undefined && held !== null && typeof held === 'object' && !isList(held) ? held : undefined;
        for (const field of Object.keys(value)) deepFreeze(value[field]!, parts?.[field]);
    }
    Object.freeze(value);
};

/**
 * One write to a component's state, as the host observes it.
 *
 * `null` means "no state", so writing `before` back undoes the write exactly. Both values are
 * frozen all the way down, so a host may keep them without copying.
 */
export interface ComponentStateWrite {
    /** The component whose state changed. */
    readonly component: string;
    /** The state before the write, or `null` when the component held none. */
    readonly before: ComponentStateRecord | null;
    /** The state after the write, or `null` when the write cleared it. */
    readonly after: ComponentStateRecord | null;
}

/**
 * The saved form of an entity's component state: every active component that declared state,
 * by name, with `null` for one that holds none right now.
 *
 * A component missing from a saved form keeps whatever its `onInitialize` set, which is how a
 * record written before component state was saved loads.
 */
export type ComponentStateSnapshot = Readonly<Record<string, ComponentStateRecord | null>>;

/** What a {@link ComponentStates} slot needs from the entity that owns it. */
export interface ComponentStatesOwner {
    /** Whether the component is active on the entity now. */
    hasComponent(component: string): boolean;
    /** Called after every write that changed a value. */
    written(write: ComponentStateWrite): void;
}

/** One component's place in {@link ComponentStates}. */
class StateSlot {
    /** The declaration that claimed the slot, or undefined while only a host has written to it. */
    public key: ComponentStateKey<ComponentStateRecord> | undefined;
    /** The state held now, frozen all the way down, or `null` for none. */
    public value: ComponentStateRecord | null = null;
    /** The state {@link StateSlot.key}'s guard accepted last. */
    public accepted: ComponentStateRecord | null = null;

    public constructor(public readonly component: string) {}
}

/**
 * Whether a slot holds a state of the shape its key declares. A held state is frozen, so the
 * guard's answer stands until the next write, and a component that reads its state several times
 * a tick does not have it checked each time.
 *
 * Returns false when the slot holds no state or the value fails the key's guard.
 *
 * @param key - The declaration that claimed the slot.
 */
const holds = <S extends ComponentStateRecord>(slot: StateSlot, key: ComponentStateKey<S>): boolean => {
    if (slot.value === null) return false;
    if (slot.accepted === slot.value) return true;
    if (!key.is(slot.value)) return false;
    slot.accepted = slot.value;
    return true;
};

/**
 * An entity's component state, keyed by component name.
 *
 * Components use {@link ComponentStates.get}, {@link ComponentStates.set} and
 * {@link ComponentStates.clear} with their declared key. A host uses
 * {@link ComponentStates.entries}, {@link ComponentStates.snapshot},
 * {@link ComponentStates.restore} and {@link ComponentStates.write}. Each change any of them makes
 * is reported to the owner.
 *
 * Every value is frozen when it is written. A component that changes its state writes a new
 * value; it never edits the one it read.
 */
export class ComponentStates {
    private readonly slots = new Map<string, StateSlot>();
    /** The slots that hold state now, in the order each was first written. */
    private readonly held = new Set<StateSlot>();

    public constructor(private readonly owner: ComponentStatesOwner) {}

    /**
     * A component's state, or undefined when it holds none.
     *
     * A stored value that fails the key's guard reads as undefined, so a component never sees a
     * shape it did not declare.
     *
     * @throws {Error} When another declaration already claimed the component name.
     */
    public get<S extends ComponentStateRecord>(key: ComponentStateKey<S>): S | undefined {
        const slot = this.claim(key);
        if (!holds(slot, key)) return undefined;
        // holds returned false for null, so slot.value is non-null here. scriptc cannot lower the
        // ComponentStateRecord-to-S narrowing the type predicate used to do, so cast through
        // unknown instead.
        return slot.value as unknown as S;
    }

    /**
     * Replaces a component's state.
     *
     * @throws {Error} When another declaration already claimed the component name.
     */
    public set<S extends ComponentStateRecord>(key: ComponentStateKey<S>, value: NoInfer<S>): void {
        this.writeSlot(this.claim(key), value);
    }

    /**
     * Removes a component's state, which is what a finished timer leaves.
     *
     * @throws {Error} When another declaration already claimed the component name.
     */
    public clear<S extends ComponentStateRecord>(key: ComponentStateKey<S>): void {
        this.writeSlot(this.claim(key), null);
    }

    /**
     * Writes a component's state by the component's name, as a host does to undo a write or to
     * restore a save. The change is reported to the owner with its before and after values, as a
     * component's own is. A write of a value equal, field by field, to the one held changes
     * nothing and reports nothing, so a component may write its state every tick without filling
     * a log.
     *
     * @param component - The component whose state is written.
     * @param value - The new state, or `null` to remove it.
     * @returns False, and nothing written, when the component declared a shape the value fails.
     */
    public write(component: string, value: ComponentStateRecord | null): boolean {
        // Clearing the state of a component that never had any leaves no slot behind.
        if (value === null && !this.slots.has(component)) return true;
        return this.writeSlot(this.slotOf(component), value);
    }

    /** The one write path: checks, freezes and reports. It answers as {@link ComponentStates.write} does. */
    private writeSlot(slot: StateSlot, value: ComponentStateRecord | null): boolean {
        if (value !== null && slot.key !== undefined && !slot.key.is(value, slot.accepted)) return false;

        const before = slot.value;
        if (before === value || (before !== null && value !== null && sameData(before, value))) return true;
        if (value === null) this.held.delete(slot);
        else {
            deepFreeze(value, before);
            if (before === null) this.held.add(slot);
        }
        slot.value = value;
        slot.accepted = slot.key === undefined ? null : value;
        this.owner.written({ component: slot.component, before, after: value });
        return true;
    }

    /** Every component that holds state now, with that state, in the order each was first written. */
    public *entries(): IterableIterator<[component: string, state: ComponentStateRecord]> {
        for (const { component, value } of this.held) if (value !== null) yield [component, value];
    }

    /**
     * The saved form: each active component that has declared saved state, sorted by name, so
     * two entities in the same state save the same form. State declared with `saved: false` is
     * left out.
     */
    public snapshot(): ComponentStateSnapshot {
        const saved: Record<string, ComponentStateRecord | null> = {};
        const slots = [...this.slots.values()].sort((left, right) => (left.component < right.component ? -1 : 1));
        for (const { component, key, value } of slots) {
            if (key === undefined || key.saved === false || !this.owner.hasComponent(component)) continue;
            saved[component] = value;
        }
        return saved;
    }

    /**
     * Writes a saved form back after the entity's components have initialized.
     *
     * Only active components are written. A component the form leaves out keeps the state its
     * `onInitialize` set, and a value that is not plain data, or fails the component's declared
     * shape, is skipped in the same way. State declared with `saved: false` is never restored,
     * so a form written before the declaration said so loads as if it left that state out.
     *
     * @param saved - A saved form, possibly parsed from an older or damaged record.
     * @returns The names of the components whose saved value was skipped as malformed.
     */
    public restore(saved: Readonly<Record<string, unknown>>): readonly string[] {
        const skipped: string[] = [];
        for (const [component, value] of Object.entries(saved)) {
            if (!this.owner.hasComponent(component) || this.slots.get(component)?.key?.saved === false) continue;
            const accepted = (value === null || isComponentStateRecord(value)) && this.write(component, value);
            if (!accepted) skipped.push(component);
        }
        return skipped;
    }

    /** The slot of the component a key declares, which the first key to ask for it claims. */
    private claim<S extends ComponentStateRecord>(key: ComponentStateKey<S>): StateSlot {
        const slot = this.slotOf(key.component);
        if (slot.key === key) return slot;
        if (slot.key !== undefined)
            throw new EntitiesErrors.DeclaresItsComponentStateTwice({ component: key.component });
        slot.key = key;
        return slot;
    }

    private slotOf(component: string): StateSlot {
        let slot = this.slots.get(component);
        if (slot === undefined) {
            slot = new StateSlot(component);
            this.slots.set(component, slot);
        }
        return slot;
    }
}
