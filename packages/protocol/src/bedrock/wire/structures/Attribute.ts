import type BinaryStream from '@jsprismarine/binaryutils';
import { NetworkUtil } from '../../../wire/networkUtil';

/** Named Bedrock entity attributes used in actor spawn and update packets. */
export const AttributeIds = {
    Absorption: 'minecraft:absorption',
    PlayerSaturation: 'minecraft:player.saturation',
    PlayerExhaustion: 'minecraft:player.exhaustion',
    KnockbackResistence: 'minecraft:knockback_resistance',
    Health: 'minecraft:health',
    Movement: 'minecraft:movement',
    FollowRange: 'minecraft:follow_range',
    PlayerHunger: 'minecraft:player.hunger',
    AttackDamage: 'minecraft:attack_damage',
    PlayerLevel: 'minecraft:player.level',
    PlayerExperience: 'minecraft:player.experience',
    UnderwaterMovement: 'minecraft:underwater_movement',
    Luck: 'minecraft:luck',
    FallDamage: 'minecraft:fall_damage',
    HorseJumpStrength: 'minecraft:horse.jump_strength',
    ZombieSpawnReinforcements: 'minecraft:zombie.spawn_reinforcements',
    LavaMovement: 'minecraft:lava_movement'
} as const;

/** The supported names in {@link AttributeIds}. */
export type AttributeId = (typeof AttributeIds)[keyof typeof AttributeIds];

const MAX_FLOAT32 = 3.4028234663852886e38;

/**
 * One `AttributeModifier` of an `AttributeData`: a named change to the attribute that its current
 * value already includes, such as the one a Speed effect puts on `minecraft:movement`.
 */
export interface AttributeModifier {
    /** `Id`, a UUID string that names the modifier, the same for each application of it. */
    readonly id: string;
    /** `Name`, such as `MovementSpeed`. */
    readonly name: string;
    /** `Amount`, a little-endian float. */
    readonly amount: number;
    /** `Operation`, a little-endian int32: how the amount applies, such as 2 to scale the total. */
    readonly operation: number;
    /** `Operand`, a little-endian int32: which value of the attribute it applies to. */
    readonly operand: number;
    /** `Is Serializable?`: whether the modifier is saved with the entity. */
    readonly serializable: boolean;
}

/** One entity attribute with its bounds, default, current value, and wire codecs. */
export class Attribute {
    private readonly name: string;
    private readonly min: number;
    private readonly max: number;
    private readonly default: number;

    /**
     * The live value.
     *
     * Not readonly: an attribute is the entity's state, not a snapshot of it. While it was
     * frozen the only way to change hunger or health was to build a whole new attribute and
     * put it somewhere, which nothing did - so every value the client ever saw was the one
     * hard-coded in {@link Attributes.getDefaults}.
     */
    private value: number;

    /** The modifiers the value includes, which an `AttributeData` lists after the name. */
    private readonly modifiers: readonly AttributeModifier[];

    /**
     * Class used to store Attribute data.
     *
     * @param {object} data - The attribute data.
     * @param {string} data.name - The name of the attribute.
     * @param {number} data.min - The minimum value of the attribute.
     * @param {number} data.max - The maximum value of the attribute.
     * @param {number} data.def - The default value of the attribute.
     * @param {number} [data.value=data.def] - The current value of the attribute.
     * @param data.modifiers - The modifiers the value includes, none by default.
     */
    public constructor({
        name,
        min,
        max,
        def,
        value,
        modifiers = []
    }: {
        name: string;
        min: number;
        max: number;
        def: number;
        value?: number;
        modifiers?: readonly AttributeModifier[];
    }) {
        this.name = name;
        this.min = min;
        this.max = max;
        this.default = def;
        this.value = Attribute.clamp(value ?? def, min, max);
        this.modifiers = modifiers;
    }

    private static clamp(value: number, min: number, max: number): number {
        // NaN survives Math.min/Math.max, and one NaN float in the packet makes the client
        // drop the whole attribute list - so it is turned back into the minimum here.
        if (!Number.isFinite(value)) return min;
        return Math.min(Math.max(value, min), max);
    }

    /**
     * Writes one attribute as the `AttributeData` that `UpdateAttributesPacket` carries.
     *
     * Protocol 2193 order: `Min Value`, `Max Value`, `Current Value`, `Default Min Value`,
     * `Default Max Value` and `Default Value` as little-endian floats, `Name` as a
     * `hashed_string` (a varuint-prefixed UTF-8 string on the wire), then `Modifiers` as a
     * varuint32 count and that many `AttributeModifier`.
     *
     * The default bounds are what the client falls back to when an attribute is reset. No
     * bounds other than the live ones are tracked here, so they are sent as the live bounds -
     * the same thing PocketMine does. Omitting them costs eight bytes per attribute and
     * desynchronizes everything after it, which the client only notices once it reads a
     * nonsensical string length further down the packet.
     *
     * Each `AttributeModifier` is `Id` and `Name` as strings, `Amount` as a little-endian float,
     * `Operation` and `Operand` as little-endian int32s and `Is Serializable?` as a byte.
     * @param stream - The network stream.
     * @see https://mojang.github.io/bedrock-protocol-docs/1.26.60/packets/update-attributes-packet/
     */
    public networkSerialize(stream: BinaryStream): void {
        stream.writeFloatLE(this.min);
        stream.writeFloatLE(this.max);
        stream.writeFloatLE(this.value);
        stream.writeFloatLE(this.min); // Default Min Value
        stream.writeFloatLE(this.max); // Default Max Value
        stream.writeFloatLE(this.default);
        NetworkUtil.writeString(stream, this.name);
        stream.writeUnsignedVarInt(this.modifiers.length);
        for (const modifier of this.modifiers) {
            NetworkUtil.writeString(stream, modifier.id);
            NetworkUtil.writeString(stream, modifier.name);
            stream.writeFloatLE(modifier.amount);
            stream.writeIntLE(modifier.operation);
            stream.writeIntLE(modifier.operand);
            stream.writeBoolean(modifier.serializable);
        }
    }

    /**
     * Writes one attribute as the `SyncedAttribute` that `AddActorPacket` carries:
     * `Attribute Name`, `Min Value`, `Current Value`, `Max Value`, with no defaults and no
     * modifiers.
     *
     * Note the order - the current value sits between the bounds here, where
     * {@link Attribute.networkSerialize} puts it after them. Getting the two confused
     * silently swaps an entity's health with its upper bound.
     * @param {BinaryStream} stream - The network stream.
     * @see https://mojang.github.io/bedrock-protocol-docs/1.26.51/packets/add-actor-packet/
     */
    public networkSerializeInitial(stream: BinaryStream): void {
        NetworkUtil.writeString(stream, this.name);
        stream.writeFloatLE(this.min);
        stream.writeFloatLE(this.value);
        stream.writeFloatLE(this.max);
    }

    /** Reads the compact `SyncedAttribute` form sent when an actor first spawns. */
    public static networkDeserializeInitial(stream: BinaryStream): Attribute {
        const name = NetworkUtil.readString(stream);
        const min = stream.readFloatLE();
        const value = stream.readFloatLE();
        const max = stream.readFloatLE();

        // The layout carries no default, so the value stands in for one.
        return new Attribute({ name, min, max, value, def: value });
    }

    /**
     * Reads one `AttributeData`, the inverse of {@link Attribute.networkSerialize}.
     * @param stream - The network stream.
     * @returns The attribute.
     */
    public static networkDeserialize(stream: BinaryStream): Attribute {
        const min = stream.readFloatLE();
        const max = stream.readFloatLE();
        const value = stream.readFloatLE();
        stream.readFloatLE(); // Default Min Value, folded into min above
        stream.readFloatLE(); // Default Max Value, folded into max above
        const def = stream.readFloatLE();

        const name = NetworkUtil.readString(stream);
        const modifiers: AttributeModifier[] = [];
        for (let index = 0, count = stream.readUnsignedVarInt(); index < count; index++) {
            modifiers.push({
                id: NetworkUtil.readString(stream),
                name: NetworkUtil.readString(stream),
                amount: stream.readFloatLE(),
                operation: stream.readIntLE(),
                operand: stream.readIntLE(),
                serializable: stream.readBoolean()
            });
        }

        return new Attribute({ min, max, value, def, name, modifiers });
    }

    public getName(): string {
        return this.name;
    }

    public getMin(): number {
        return this.min;
    }

    public getMax(): number {
        return this.max;
    }

    public getDefault(): number {
        return this.default;
    }

    public getValue(): number {
        return this.value;
    }

    /** The modifiers the value includes. */
    public getModifiers(): readonly AttributeModifier[] {
        return this.modifiers;
    }

    /**
     * Set the current value, clamped to the attribute's bounds.
     * @param {number} value - The wanted value.
     * @returns {boolean} `true` if the stored value actually changed.
     */
    public setValue(value: number): boolean {
        const clamped = Attribute.clamp(value, this.min, this.max);
        if (clamped === this.value) return false;

        this.value = clamped;
        return true;
    }

    /**
     * Restore the attribute to its default value.
     * @returns {boolean} `true` if the stored value actually changed.
     */
    public reset(): boolean {
        return this.setValue(this.default);
    }

    /**
     * Copy of this attribute, at its current value and with its modifiers.
     * @returns {Attribute} The copy.
     */
    public clone(): Attribute {
        return new Attribute({
            name: this.name,
            min: this.min,
            max: this.max,
            def: this.default,
            value: this.value,
            modifiers: this.modifiers
        });
    }
}

/**
 * The attributes of a single entity.
 *
 * Keyed by name, because that is how the protocol addresses them and how everything that
 * changes one refers to it. It used to be an array that was never written to, next to a
 * `getDefaults()` that built a fresh list on every call - so an entity had no attribute
 * state at all, and the client was handed the same constants at every spawn.
 */
export class Attributes {
    private readonly attributes = new Map<string, Attribute>();

    /**
     * Names whose value changed since the last {@link Attributes.clearDirty}.
     *
     * The client accepts a partial attribute list, so only what moved has to be sent.
     */
    private readonly dirty = new Set<string>();

    /**
     * @param {Attribute[]} [attributes=Attributes.getDefaults()] - The attributes to start from.
     */
    public constructor(attributes: Attribute[] = Attributes.getDefaults()) {
        for (const attribute of attributes) this.attributes.set(attribute.getName(), attribute);
    }

    /**
     * The attributes every living entity has.
     *
     * Deliberately not the whole of {@link AttributeIds}. An attribute is a property of the
     * actor it belongs to, and the client looks each one up in the actor's own map: names
     * that actor does not have are not "extra information", they are entries with nowhere to
     * go. Handing a cow `minecraft:player.hunger` - or a horse's jump strength to a player -
     * is how the whole list ends up ignored.
     * @returns {Attribute[]} Freshly built attributes, safe to mutate.
     */
    public static getDefaults(): Attribute[] {
        return [
            new Attribute({
                name: AttributeIds.Health,
                min: 0,
                max: 20,
                def: 20
            }),
            new Attribute({
                name: AttributeIds.Absorption,
                min: 0,
                max: MAX_FLOAT32,
                def: 0
            }),
            new Attribute({
                name: AttributeIds.KnockbackResistence,
                min: 0,
                max: 1,
                def: 0
            }),
            new Attribute({
                name: AttributeIds.Movement,
                min: 0,
                max: MAX_FLOAT32,
                def: 0.1
            }),
            new Attribute({
                name: AttributeIds.UnderwaterMovement,
                min: 0,
                max: MAX_FLOAT32,
                def: 0.02
            }),
            new Attribute({
                name: AttributeIds.LavaMovement,
                min: 0,
                max: MAX_FLOAT32,
                def: 0.02
            }),
            new Attribute({
                name: AttributeIds.FollowRange,
                min: 0,
                max: 2048,
                def: 16
            }),
            new Attribute({
                name: AttributeIds.AttackDamage,
                min: 0,
                max: MAX_FLOAT32,
                def: 1
            })
        ];
    }

    /**
     * The above, plus the ones only a player has: the food bar and its two hidden
     * counterparts, experience, and luck.
     * @returns {Attribute[]} Freshly built attributes, safe to mutate.
     */
    public static getPlayerDefaults(): Attribute[] {
        return [
            ...Attributes.getDefaults(),
            new Attribute({
                name: AttributeIds.PlayerHunger,
                min: 0,
                max: 20,
                def: 20
            }),
            new Attribute({
                name: AttributeIds.PlayerSaturation,
                min: 0,
                max: 20,
                // Java's `FoodData` starts a player on 5 saturation.
                def: 5
            }),
            // Java's `FoodData.addExhaustion` caps the exhaustion counter at 40, and its `tick`
            // spends it 4 at a time.
            new Attribute({
                name: AttributeIds.PlayerExhaustion,
                min: 0,
                max: 40,
                def: 0
            }),
            new Attribute({
                name: AttributeIds.PlayerLevel,
                min: 0,
                max: 24791,
                def: 0
            }),
            new Attribute({
                name: AttributeIds.PlayerExperience,
                min: 0,
                max: 1,
                def: 0
            }),
            new Attribute({
                name: AttributeIds.Luck,
                min: -1024,
                max: 1024,
                def: 0
            })
        ];
    }

    /**
     * Every attribute the entity has.
     * @returns {Attribute[]} The attributes.
     */
    public getAttributes(): Attribute[] {
        return Array.from(this.attributes.values());
    }

    /**
     * Look one attribute up by name.
     * @param {string} name - The attribute's namespaced id, see {@link AttributeIds}.
     * @returns {Attribute | null} The attribute, or `null` if the entity has none by that name.
     */
    public getAttribute(name: string): Attribute | null {
        return this.attributes.get(name) ?? null;
    }

    /**
     * Add an attribute, replacing any attribute of the same name.
     * @param {Attribute} attribute - The attribute.
     */
    public setAttribute(attribute: Attribute): void {
        this.attributes.set(attribute.getName(), attribute);
        this.dirty.add(attribute.getName());
    }

    /**
     * The current value of one attribute.
     * @param {string} name - The attribute's namespaced id, see {@link AttributeIds}.
     * @param {number} [fallback=0] - Returned when the entity has no such attribute.
     * @returns {number} The value.
     * @example
     * ```typescript
     * const food = player.attributes.getValue(AttributeIds.PlayerHunger);
     * ```
     */
    public getValue(name: string, fallback = 0): number {
        return this.getAttribute(name)?.getValue() ?? fallback;
    }

    /**
     * Set the value of one attribute, clamped to its bounds.
     * @param {string} name - The attribute's namespaced id, see {@link AttributeIds}.
     * @param {number} value - The wanted value.
     * @returns {boolean} `true` if the value changed, and so needs sending to clients.
     */
    public setValue(name: string, value: number): boolean {
        const attribute = this.getAttribute(name);
        if (!attribute?.setValue(value)) return false;

        this.dirty.add(name);
        return true;
    }

    /**
     * Add to the value of one attribute, clamped to its bounds.
     * @param {string} name - The attribute's namespaced id, see {@link AttributeIds}.
     * @param {number} delta - How much to add; may be negative.
     * @returns {boolean} `true` if the value changed.
     */
    public addValue(name: string, delta: number): boolean {
        const attribute = this.getAttribute(name);
        if (!attribute) return false;

        return this.setValue(name, attribute.getValue() + delta);
    }

    /**
     * Put every attribute back to its default value, as vanilla does on respawn.
     */
    public reset(): void {
        for (const [name, attribute] of this.attributes) {
            if (attribute.reset()) this.dirty.add(name);
        }
    }

    /**
     * The attributes whose value changed since they were last sent.
     * @returns {Attribute[]} The changed attributes.
     */
    public getDirty(): Attribute[] {
        return Array.from(this.dirty)
            .map((name) => this.attributes.get(name))
            .filter((attribute): attribute is Attribute => attribute !== undefined);
    }

    /**
     * Forget which attributes changed. Called once they have been sent.
     */
    public clearDirty(): void {
        this.dirty.clear();
    }

    /**
     * Mark every attribute as needing to be sent again, for instance because the client
     * rebuilt its player from scratch.
     */
    public markAllDirty(): void {
        for (const name of this.attributes.keys()) this.dirty.add(name);
    }
}
