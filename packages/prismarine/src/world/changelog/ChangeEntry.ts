import type { ActorEvent, LevelEvent, LevelSoundEvent } from '@jsprismarine/minecraft';

import { blockPositionKey } from '../positionKeys';
import type { PlainData, PlainRecord } from './PlainData';

/** An entity's runtime id, the only way an entry refers to an entity. */
export type EntityId = bigint;

/**
 * The address and value types of one field kind.
 *
 * The constraints are the plain-data check: a field kind whose address or value is not
 * {@link PlainData} does not compile.
 */
export type FieldKindShape<Address extends PlainRecord, Value extends PlainData> = {
    /** Which field of the world the entry changed. */
    readonly address: Address;
    /** What the field holds. */
    readonly value: Value;
};

/**
 * Every kind of field a field entry can change, by name.
 *
 * Adding a field kind is adding a member here and a coalescing key in `FIELD_KEYS` below. The
 * log, spans, inversion and the reader handle every kind the same way, so none of them changes.
 */
export interface FieldKinds {
    /** One field of one entity, such as `position` or `health`. */
    entity: FieldKindShape<{ readonly entity: EntityId; readonly field: string }, PlainData>;
    /** The block at a position, on one storage layer, as a block runtime id. */
    block: FieldKindShape<
        { readonly x: number; readonly y: number; readonly z: number; readonly layer: number },
        number
    >;
    /** One slot of one of an entity's containers, holding an item's saved form or nothing. */
    'inventory-slot': FieldKindShape<
        { readonly entity: EntityId; readonly container: string; readonly slot: number },
        PlainRecord | null
    >;
    /** One field of the block entity at a position. */
    'block-entity': FieldKindShape<
        { readonly x: number; readonly y: number; readonly z: number; readonly field: string },
        PlainData
    >;
    /**
     * A position waiting for a block update, as the tick it comes due, or nothing. The queue runs
     * in the order positions were first queued, which a reader that applies the entries in order
     * keeps.
     */
    'block-update': FieldKindShape<{ readonly x: number; readonly y: number; readonly z: number }, number | null>;
    /**
     * A scheduled block or fluid tick, addressed by its list, its position and the block or fluid
     * it runs for, holding its timing, or nothing.
     */
    'scheduled-tick': FieldKindShape<
        {
            readonly list: 'block' | 'fluid';
            readonly x: number;
            readonly y: number;
            readonly z: number;
            readonly type: string;
        },
        { readonly triggerTick: number; readonly priority: number; readonly subTickOrder: number } | null
    >;
}

/** The name of a field kind. */
export type FieldKind = keyof FieldKinds;

/**
 * One field changed from `before` to `after`. Its inverse writes `before` back.
 *
 * `FieldEntry` alone is the union over every kind, and checking `field` narrows `address` and
 * the values to that kind's types.
 */
export type FieldEntry<K extends FieldKind = FieldKind> = {
    [P in K]: {
        readonly kind: 'field';
        /** Which kind of field changed. */
        readonly field: P;
        /** Which field of that kind. */
        readonly address: FieldKinds[P]['address'];
        /** The value the field held before the change. */
        readonly before: FieldKinds[P]['value'];
        /** The value the field holds after the change. */
        readonly after: FieldKinds[P]['value'];
    };
}[K];

/**
 * An entity entered or left the world's store.
 *
 * It carries the entity's saved form, which is the state the entity had at that moment, so the
 * inverse of a departure can add the entity back. The inverse of an arrival is a departure with
 * the same saved form.
 */
export type MembershipEntry = {
    readonly kind: 'membership';
    /** Whether the entity entered or left. */
    readonly change: 'enter' | 'leave';
    /** Which entity. */
    readonly entity: EntityId;
    /** The entity's saved form at the moment it entered or left. */
    readonly saved: PlainRecord;
};

/**
 * A chunk entered or left the world.
 *
 * It names the chunk and does not carry its content: a loaded or generated chunk arrives as an
 * input, so the input record holds the content. Because of that, a chunk entry has no inverse,
 * and history cannot be read backward past one.
 */
export type ChunkEntry = {
    readonly kind: 'chunk';
    /** Whether the chunk entered or left. */
    readonly change: 'enter' | 'leave';
    /** The chunk's x coordinate, in chunks. */
    readonly x: number;
    /** The chunk's z coordinate, in chunks. */
    readonly z: number;
};

/**
 * A step of a living entity's death, as Java's `LivingEntity` runs it.
 *
 * - `dying`: it died, and stays in the world for its death animation. Java's `die` broadcasts
 *   entity event 3.
 * - `gone`: the animation ran its 20 ticks and the body vanishes in a puff of smoke. Java's
 *   `tickDeath` broadcasts entity event 60. A mob leaves the world right after; a dead player
 *   stays in it, out of sight, until it respawns.
 * - `revived`: a dead player came back alive, and the players who saw it die see it standing
 *   again.
 *
 * @javaSee LivingEntity.tickDeath
 */
export type DeathStage = 'dying' | 'gone' | 'revived';

/**
 * One sound of an entity's step: a block's step sound, or a sound of the entity's own.
 *
 * - `block`: the step sound of the block's sound set, by Bedrock runtime id, at the set's step
 *   volume and pitch, or muffled, quieter and lower, as Java's `Entity.playMuffledStepSound`
 *   plays it. `event` names a Java sound event played in place of the set's step sound at the
 *   same volume and pitch, as a horse's hooves on wood.
 * - `own`: a Java sound event of the entity's own, such as `minecraft:entity.zombie.step`.
 * @javaSee Entity.playMuffledStepSound
 */
export type StepSound =
    | {
          readonly kind: 'block';
          readonly block: number;
          readonly muffled: boolean;
          readonly event?: string;
      }
    | { readonly kind: 'own'; readonly event: string; readonly volume: number; readonly pitch: number };

/**
 * The data of one occurrence kind, checked to be plain data where it is declared.
 */
export type OccurrenceShape<Data extends PlainRecord> = Data;

/**
 * Every kind of one-shot occurrence, by name, with its data.
 *
 * An occurrence changes no state. It is in the log because replication has to send it and
 * nothing in the state afterwards would show it happened. Adding a kind is adding a member here.
 * Replication owns what each kind carries and extends these when it reads them.
 */
export interface OccurrenceKinds {
    /** An actor event on one entity, such as being hurt, dying or eating. */
    'actor-event': OccurrenceShape<{
        readonly entity: EntityId;
        readonly event: ActorEvent;
        readonly data: number;
        /**
         * An item identifier whose runtime id in each viewer's protocol goes out as the data, for
         * the events that carry an item, such as `FEED`. Item ids differ between protocols.
         */
        readonly item?: string;
    }>;
    /**
     * An entity took a blow that hurt it: it flashes and plays its hurt sound, and a player's
     * camera tilts toward the blow.
     */
    hurt: OccurrenceShape<{
        readonly entity: EntityId;
        /** The Java damage type the blow stands for, such as `minecraft:player_attack`. */
        readonly damageType: string;
        /** The entity answerable for the blow, or null. */
        readonly cause: EntityId | null;
        /** What landed the blow, or null. */
        readonly direct: EntityId | null;
        /** Which way the blow came from, in degrees from where the entity faces. */
        readonly yaw: number;
    }>;
    /**
     * An attacker landed a critical hit, which bursts in stars around the target, or a blow its
     * weapon's enchantments added damage to, which Java bursts in magic stars.
     */
    critical: OccurrenceShape<{
        readonly attacker: EntityId;
        readonly target: EntityId;
        /** Where the target stood. */
        readonly x: number;
        readonly y: number;
        readonly z: number;
        /** Whether the blow was a critical hit. */
        readonly critical: boolean;
        /** Whether the weapon's enchantments added damage. */
        readonly magic: boolean;
    }>;
    /**
     * A falling block came to rest as the block at a position, which the players tracking the
     * falling block are shown at once.
     */
    'transient-block': OccurrenceShape<{
        readonly entity: EntityId;
        readonly x: number;
        readonly y: number;
        readonly z: number;
    }>;
    /** An explosion went off, which clients near it draw. */
    explosion: OccurrenceShape<{
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly radius: number;
        /** How many blocks it broke. */
        readonly blockCount: number;
        /** Whether it is the large kind: one that breaks blocks, with a radius of 2 or more. */
        readonly large: boolean;
    }>;
    /** A step of an entity's death, which each edition shows its own way: see {@link DeathStage}. */
    death: OccurrenceShape<{ readonly entity: EntityId; readonly stage: DeathStage }>;
    /** An entity's animation, such as swinging an arm. */
    animate: OccurrenceShape<{
        readonly entity: EntityId;
        readonly action: number;
        /** What the action carries, zero for the ones that carry nothing. */
        readonly data: number;
        /** What caused a swing, by name, or null. */
        readonly swingSource: string | null;
    }>;
    /**
     * A block made a noise, such as a hit while it is mined. The position is the block's, and
     * replication centers the sound in it.
     */
    'block-sound': OccurrenceShape<{
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly sound: LevelSoundEvent;
        /** The runtime id of the block that made it. */
        readonly block: number;
        /** A player whose own client already plays it, or null when everybody near hears it. */
        readonly except: EntityId | null;
        /**
         * The player whose action made it, such as the one who placed the block, or null for
         * none. A client of an edition that plays its own player's sound of that kind leaves it
         * out.
         */
        readonly madeBy: EntityId | null;
    }>;
    /** A sound by its client definition's name, such as `random.chestopen`, at a point. */
    'named-sound': OccurrenceShape<{
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly name: string;
        /** A multiplier on the definition's volume. */
        readonly volume: number;
        /** A multiplier on the definition's pitch. */
        readonly pitch: number;
        /** The player whose click made it, whose Java client plays it itself, or null. */
        readonly madeBy: EntityId | null;
        /** How far away, in blocks, players are sent it, when not the usual sound radius. */
        readonly radius?: number;
        /** The entity it comes from and follows as it moves, which a Java client tracking it is told. */
        readonly follows?: EntityId;
    }>;
    /** A particle effect by its identifier, such as `minecraft:crop_growth_emitter`, at a point. */
    'named-particle': OccurrenceShape<{
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly name: string;
    }>;
    /** A numbered level event, such as a block's cracks or a splash, at a point or for the whole world. */
    'world-effect': OccurrenceShape<{
        /** Where, or null for the world as a whole. */
        readonly position: { readonly x: number; readonly y: number; readonly z: number } | null;
        readonly effect: LevelEvent;
        readonly data: number;
        /** The player whose own client already played it, such as the one that broke the block, or null. */
        readonly madeBy?: EntityId | null;
    }>;
    /** A block-defined event, such as a chest lid opening, whose type and value the block reads. */
    'block-event': OccurrenceShape<{
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly type: number;
        readonly value: number;
    }>;
    /** An entity made a noise, such as being hit or swinging at something, where it stood. */
    'actor-sound': OccurrenceShape<{
        readonly entity: EntityId;
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly sound: LevelSoundEvent;
        /** The entity's type, which tells a client whose sound to play. */
        readonly type: string;
    }>;
    /**
     * A step an entity made as it walked, which a Bedrock client works out itself and a Java
     * client is sent, as Java's `Entity.playStepSound` and its overrides play it. Never sent to
     * the stepping player's own client, which plays its steps itself.
     * @javaSee Entity.playStepSound
     */
    step: OccurrenceShape<{
        readonly entity: EntityId;
        readonly x: number;
        readonly y: number;
        readonly z: number;
        /** The entity's type, which the step plays in the sound category of. */
        readonly type: string;
        /** The sounds the step plays, two for a player on a carpet or a thin snow layer. */
        readonly sounds: readonly StepSound[];
    }>;
    /**
     * A sound a client reported making, passed on to the players near it with the fields the
     * client sent.
     */
    'relayed-sound': OccurrenceShape<{
        /** The player whose client made it, which already played it. */
        readonly sender: EntityId;
        readonly x: number;
        readonly y: number;
        readonly z: number;
        /** The sound, or -1 for a name outside the server's enum. */
        readonly sound: number;
        readonly data: number;
        readonly type: string;
        readonly baby: boolean;
        readonly global: boolean;
        /** The entity the sound belongs to, or -1 for none. */
        readonly actor: EntityId;
        /** Where a projectile sound was fired from, or null. */
        readonly firedAt: { readonly x: number; readonly y: number; readonly z: number } | null;
    }>;
    /**
     * An impulse aimed at a body whose client owns its movement, such as a blow's knockback on a
     * player: the server cannot move that body, so the client is asked to
     * ([ADR 0008](../../../../../docs/adr/0008-one-entity-model.md)).
     */
    impulse: OccurrenceShape<{ readonly entity: EntityId; readonly x: number; readonly y: number; readonly z: number }>;
    /**
     * A body the server moves itself changed course sharply: a jump, a knockback or a push added
     * to its velocity, or a dropped stack landing. Replication sends such an entity's movement on
     * that tick rather than at its next update interval, as Java's `Entity.needsSync` makes
     * `ServerEntity.sendChanges` do.
     *
     * @javaSee Entity.needsSync
     * @javaSee ServerEntity.sendChanges
     */
    'needs-sync': OccurrenceShape<{ readonly entity: EntityId }>;
    /**
     * Clients are told what stands at a position although it did not change, such as for a client
     * that drew a placement the server refused. It carries the block runtime id it shows, since
     * replication keeps no copy of the blocks.
     */
    'block-shown': OccurrenceShape<{
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly block: number;
    }>;
    /**
     * A player's client is told what one of its own slots holds although no write is logged for
     * it: the slot's write was undone, and the stack written back carries a new network id, which
     * the client has to learn before it can name the stack in a request.
     */
    'slot-shown': OccurrenceShape<{
        /** The player that carries the slot. */
        readonly entity: EntityId;
        /** The container, as an `inventory-slot` entry names it. */
        readonly container: string;
        readonly slot: number;
    }>;
    /**
     * One of an entity's status effects was added, changed or taken off. The entity's
     * `statusEffects` field carries the whole list, and this says which effect changed and how,
     * which is what clients are sent.
     */
    'status-effect': OccurrenceShape<{
        readonly entity: EntityId;
        readonly change: 'add' | 'update' | 'remove';
        /** The effect as it now is, or as it was for one taken off. */
        readonly effect: {
            readonly id: string;
            readonly amplifier: number;
            readonly durationTicks: number;
            readonly ambient: boolean;
            readonly showParticles: boolean;
            readonly showIcon: boolean;
        };
    }>;
    /** An entity's emote. */
    emote: OccurrenceShape<{
        readonly entity: EntityId;
        /** The emote piece's uuid. */
        readonly emote: string;
        readonly lengthTicks: number;
        /** The account the emote belongs to, as the server knows it. */
        readonly xuid: string;
        readonly platformId: string;
        readonly flags: number;
    }>;
    /**
     * A staged action that a guard vetoed, which is all the log holds of it
     * ([ADR 0013](../../../../../docs/adr/0013-vetoable-actions-are-staged.md)).
     */
    'action-rejected': OccurrenceShape<{ readonly action: string; readonly entity: EntityId; readonly guard: string }>;
}

/** The name of an occurrence kind. */
export type OccurrenceKind = keyof OccurrenceKinds;

/** A one-shot occurrence. It changes no state, so its inverse is nothing. */
export type OccurrenceEntry<K extends OccurrenceKind = OccurrenceKind> = {
    [P in K]: {
        readonly kind: 'occurrence';
        /** Which kind of occurrence. */
        readonly occurrence: P;
        /** What replication needs to send it. */
        readonly data: OccurrenceKinds[P];
    };
}[K];

/**
 * One entry of the change log ([ADR 0012](../../../../../docs/adr/0012-the-change-log-is-the-history.md)).
 *
 * Every entry is {@link PlainData}, so a sealed tick can be handed to another thread as it is.
 * Checking `kind` narrows to one of the four entry types.
 */
export type ChangeEntry = FieldEntry | MembershipEntry | ChunkEntry | OccurrenceEntry;

/**
 * Whether an entry is one replication sends blocks from: a block, a block entity field or a
 * shown block.
 * @param {ChangeEntry} entry - The entry.
 * @returns {boolean} Whether it is about blocks.
 */
export const isBlockEntry = (entry: ChangeEntry): boolean =>
    (entry.kind === 'field' && (entry.field === 'block' || entry.field === 'block-entity')) ||
    (entry.kind === 'occurrence' && entry.occurrence === 'block-shown');

/**
 * Whether an entry made between ticks is held for the next tick, which is when replication
 * sends it, rather than counted as unlogged: a state entry, or an occurrence replication sends.
 * A vetoed action is a record and not a send, so it is not held, and neither is a chunk.
 * @param {ChangeEntry} entry - The entry.
 * @returns {boolean} Whether the next tick takes it.
 */
export const isCarriedEntry = (entry: ChangeEntry): boolean =>
    entry.kind === 'membership' ||
    entry.kind === 'field' ||
    (entry.kind === 'occurrence' && entry.occurrence !== 'action-rejected');

/**
 * An entry that changes authoritative state and has an inverse: what a store applies.
 */
export type StateEntry = FieldEntry | MembershipEntry;

/**
 * Returns the entry that undoes `entry`.
 *
 * A field entry's inverse writes the before-value, and a membership entry's inverse reverses the
 * direction with the same saved form. Applying an entry and then its inverse leaves the state
 * where it was, and the inverse of the inverse equals the original.
 * @param {StateEntry} entry - The entry to undo.
 * @returns {StateEntry} The entry that undoes it.
 */
export function inverseOf(entry: StateEntry): StateEntry {
    if (entry.kind === 'membership') return { ...entry, change: entry.change === 'enter' ? 'leave' : 'enter' };
    return invertField(entry);
}

function invertField<K extends FieldKind>(entry: FieldEntry<K>): FieldEntry<K> {
    return { ...entry, before: entry.after, after: entry.before };
}

/** A key that identifies one field within its kind, for coalescing. */
export type FieldKey = string | number | bigint;

const FIELD_KEYS: { readonly [K in FieldKind]: (address: FieldKinds[K]['address']) => FieldKey } = {
    entity: ({ entity, field }) => `${entity}:${field}`,
    // The common layer packs into one exact integer. Other layers are rare, so a string is fine.
    block: ({ x, y, z, layer }) => (layer === 0 ? blockPositionKey(x, y, z) : `${layer}:${x},${y},${z}`),
    'inventory-slot': ({ entity, container, slot }) => `${entity}:${container}:${slot}`,
    'block-entity': ({ x, y, z, field }) => `${x},${y},${z}:${field}`,
    'block-update': ({ x, y, z }) => blockPositionKey(x, y, z),
    'scheduled-tick': ({ list, x, y, z, type }) => `${list}:${x},${y},${z}:${type}`
};

/**
 * Returns the key of the field `entry` changed. Two entries of the same kind change the same
 * field exactly when their keys are equal.
 * @param {FieldEntry} entry - The entry.
 * @returns {FieldKey} The field's key within its kind.
 */
export function fieldKey<K extends FieldKind>(entry: FieldEntry<K>): FieldKey {
    const key: (address: FieldKinds[K]['address']) => FieldKey = FIELD_KEYS[entry.field];
    return key(entry.address);
}
